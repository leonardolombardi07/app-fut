#!/usr/bin/env node
/*
 * What a release must never change in the data, read before and after it
 * (docs/operations.md, "Deploying"): the release job runs it on its copy of
 * `production` around the rehearsal, which applies the migrations and the row
 * upgrades as production will get them.
 *
 *   node scripts/invariants.mjs snapshot <file>   read the database, write the readings
 *   node scripts/invariants.mjs compare <file>    read it again and fail on any break
 *
 * The database is the migrator's: `DATABASE_URL_UNPOOLED`, or a `pglite://`
 * folder in `DATABASE_URL` (the local proof). Every query runs in a READ ONLY
 * transaction. Only counts and hashes are printed or written, never a row:
 * this log is read by more people than production's data is.
 *
 * What breaks a release:
 * - money: the ledger's rows, kinds, amounts, groups and times (a hash), and
 *   the centavos they sum; each group's balances with the payers unnamed (a
 *   hash), which the fold may rename and never move. Balances and the caixa
 *   are a projection of these.
 * - memberships: everyone in a group stays in it. Before the Person and Player
 *   fold that is the membership tables (live and removed); after it, the
 *   players that carry a standing. The fold turns one into the other.
 * - dangling: rows of money and attendance that name no live player of their
 *   own group may not grow.
 * - nothing that counts may shrink: groups, sessions, attendances, matches,
 *   events, tallies, polls, competitions, attribute changes, invites.
 * - no invalid index afterwards.
 *
 * The ledger's whole-body hash is printed as a notice when it changes: the
 * fold may re-point a shared player's money rows to the Player of their group,
 * which changes the body and not the money (docs/release-plan.md).
 */

import { readFile, writeFile } from 'node:fs/promises'

const [action, file] = process.argv.slice(2)
if ((action !== 'snapshot' && action !== 'compare') || file === undefined) {
  console.error('Usage: node scripts/invariants.mjs snapshot|compare <file>')
  process.exit(2)
}

function line(event, fields = {}) {
  console.log(JSON.stringify({ time: new Date().toISOString(), event, ...fields }))
}

/** Read only, whatever the text says: the server refuses a write in such a transaction. */
async function open() {
  const pooled = process.env.DATABASE_URL ?? ''
  if (pooled.startsWith('pglite://')) {
    const { PGlite } = await import('@electric-sql/pglite')
    const local = await PGlite.create(pooled.slice('pglite://'.length))
    return {
      query: async (text) => {
        await local.query('BEGIN READ ONLY')
        try {
          return (await local.query(text)).rows
        } finally {
          await local.query('ROLLBACK')
        }
      },
      close: () => local.close(),
    }
  }
  const direct = process.env.DATABASE_URL_UNPOOLED ?? ''
  if (direct === '') {
    console.error('Neither DATABASE_URL_UNPOOLED nor a pglite:// DATABASE_URL is set')
    process.exit(2)
  }
  const { default: postgres } = await import('postgres')
  /** A notice (an index already there, say) is no answer this script reads. */
  function ignoreNotice() {
    return undefined
  }
  const sql = postgres(direct, {
    max: 1,
    idle_timeout: 0,
    connect_timeout: 30,
    onnotice: ignoreNotice,
  })
  return {
    query: async (text) => [...(await sql.begin('read only', (tx) => tx.unsafe(text)))],
    close: () => sql.end({ timeout: 5 }),
  }
}

const counted = [
  'groups',
  'sessions',
  'attendances',
  'matches',
  'match_events',
  'tallies',
  'polls',
  'competitions',
  'attribute_changes',
  'invites',
]

/* Text from scripts/rehearse/report.mjs (`money`, `dangling`, `membershipRows`), where the single jump was rehearsed. */
const queries = {
  money: `SELECT count(*)::int AS rows,
      md5(coalesce(string_agg(key || '|' || coalesce(body->>'kind', '') || '|' || coalesce(body->>'amount', '') || '|' || coalesce(body->>'groupId', '') || '|' || coalesce(body->>'at', ''), ',' ORDER BY key), '')) AS hash,
      coalesce(sum(coalesce((body->>'amount')::bigint, 0)), 0)::text AS centavos
    FROM ledger WHERE NOT gone`,
  /* Every group's balances with the payers left unnamed: per group, the sorted list of each
     payer's total and row count. The fold may give a player shared across groups a Player of
     each group, which renames the payer and keeps this; money moved between payers, between
     groups, or split off a payer changes it. Ids never leave the query. */
  balances: `WITH per AS (
        SELECT body->>'groupId' AS g, sum(coalesce((body->>'amount')::bigint, 0)) AS s, count(*) AS n
        FROM ledger WHERE NOT gone AND body ? 'playerId' GROUP BY body->>'groupId', body->>'playerId'),
      grouped AS (SELECT g, string_agg(s::text || 'x' || n::text, ',' ORDER BY s, n) AS list FROM per GROUP BY g)
    SELECT count(*)::int AS groups, md5(coalesce(string_agg(coalesce(g, '') || ':' || list, ';' ORDER BY g), '')) AS hash FROM grouped`,
  /* How many payers hold money in more than one group: what the fold resolves (a count only). */
  sharedPayers: `SELECT count(*)::int AS rows FROM (SELECT body->>'playerId' FROM ledger WHERE NOT gone AND body ? 'playerId'
      GROUP BY body->>'playerId' HAVING count(DISTINCT body->>'groupId') > 1) AS shared`,
  ledgerBody: `SELECT md5(coalesce(string_agg(key || '=' || body::text, '|' ORDER BY key), '')) AS hash FROM ledger WHERE NOT gone`,
  standings: `SELECT count(*)::int AS players FROM players WHERE NOT gone AND body ? 'standing'`,
  membershipTables: `SELECT (SELECT count(*) FROM memberships WHERE NOT gone)::int
      + (SELECT count(*) FROM removed_memberships WHERE NOT gone)::int AS rows`,
  danglingLedger: `SELECT count(*)::int AS rows FROM ledger l WHERE NOT l.gone AND l.body ? 'playerId'
      AND NOT EXISTS (SELECT 1 FROM players p WHERE NOT p.gone AND p.key = l.body->>'playerId' AND p.body->>'groupId' = l.body->>'groupId')`,
  danglingRecordedBy: `SELECT count(*)::int AS rows FROM ledger l WHERE NOT l.gone AND l.body ? 'recordedBy'
      AND NOT EXISTS (SELECT 1 FROM players p WHERE NOT p.gone AND p.key = l.body->>'recordedBy' AND p.body->>'groupId' = l.body->>'groupId')`,
  danglingAttendances: `SELECT count(*)::int AS rows FROM attendances a JOIN sessions s ON s.key = a.body->>'sessionId' AND NOT s.gone
      WHERE NOT a.gone AND NOT EXISTS (SELECT 1 FROM players p WHERE NOT p.gone AND p.key = a.body->>'playerId' AND p.body->>'groupId' = s.body->>'groupId')`,
  invalidIndexes: `SELECT count(*)::int AS rows FROM pg_index WHERE NOT indisvalid`,
  ...Object.fromEntries(
    counted.map((table) => [
      table,
      `SELECT count(*)::int AS rows FROM ${table} WHERE NOT gone${table === 'groups' ? ' AND deleted_at IS NULL' : ''}`,
    ]),
  ),
}

/** One reading: a missing table is `null`, not a failure (an older or newer shape). */
async function read(db) {
  const readings = {}
  for (const [name, text] of Object.entries(queries)) {
    try {
      const [row] = await db.query(text)
      readings[name] = row ?? null
    } catch {
      readings[name] = null
    }
  }
  /* Who is in a group, in whichever form the store holds it now. */
  const standing = readings.standings?.players ?? 0
  readings.members =
    standing > 0
      ? standing
      : (readings.membershipTables?.rows ?? readings.standings?.players ?? null)
  return readings
}

const db = await open()
let now
try {
  now = await read(db)
} finally {
  await db.close()
}

if (action === 'snapshot') {
  await writeFile(file, JSON.stringify(now))
  line('invariants.snapshot', { readings: summary(now) })
  process.exit(0)
}

/** What is printed: counts and hashes only. */
function summary(readings) {
  return {
    ledgerRows: readings.money?.rows ?? null,
    moneyHash: readings.money?.hash ?? null,
    centavos: readings.money?.centavos ?? null,
    balancesHash: readings.balances?.hash ?? null,
    groupsWithMoney: readings.balances?.groups ?? null,
    sharedPayers: readings.sharedPayers?.rows ?? null,
    ledgerBodyHash: readings.ledgerBody?.hash ?? null,
    members: readings.members,
    dangling: {
      ledger: readings.danglingLedger?.rows ?? null,
      recordedBy: readings.danglingRecordedBy?.rows ?? null,
      attendances: readings.danglingAttendances?.rows ?? null,
    },
    invalidIndexes: readings.invalidIndexes?.rows ?? null,
    counts: Object.fromEntries(counted.map((table) => [table, readings[table]?.rows ?? null])),
  }
}

const before = JSON.parse(await readFile(file, 'utf8'))
const was = summary(before)
const is = summary(now)
const broken = []

/* A reading that failed on both sides would compare equal: unread money is broken. */
for (const [name, value] of Object.entries({
  ledgerRows: is.ledgerRows,
  moneyHash: is.moneyHash,
  centavos: is.centavos,
  balancesHash: is.balancesHash,
})) {
  if (value === null || was[name] === null) broken.push(`${name} could not be read`)
}
if (was.ledgerRows !== is.ledgerRows) broken.push('ledger rows')
if (was.moneyHash !== is.moneyHash) broken.push('money (kind, amount, group, time)')
if (was.centavos !== is.centavos) broken.push('centavos')
if (was.balancesHash !== is.balancesHash) broken.push("each group's balances (payers unnamed)")
if (was.members !== null && was.members !== is.members) broken.push('members of groups')
for (const kind of ['ledger', 'recordedBy', 'attendances']) {
  const from = was.dangling[kind]
  const to = is.dangling[kind]
  if (from !== null && (to === null || to > from)) broken.push(`dangling ${kind}`)
}
if (is.invalidIndexes !== 0) broken.push('invalid indexes')
for (const table of counted) {
  const from = was.counts[table]
  const to = is.counts[table]
  if (from !== null && (to === null || to < from)) broken.push(`${table} shrank`)
}

if (was.ledgerBodyHash !== is.ledgerBodyHash) {
  line('invariants.notice', {
    note: 'the ledger rows changed outside their money: the fold re-points a shared player; money is compared on its own',
  })
}
if (broken.length > 0) {
  line('invariants.broken', { broken, before: was, after: is })
  process.exit(1)
}
line('invariants.kept', { before: was, after: is })
