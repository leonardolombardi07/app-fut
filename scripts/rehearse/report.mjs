#!/usr/bin/env node
/*
 * The release plan's read-only SQL (docs/release-plan.md), run on the local
 * rehearsal's PGlite folder while no API holds it (PGlite is one process), or
 * on a Postgres database (the dress rehearsal on a copy of production).
 *
 *   node report.mjs <pglite folder> <apps/api of the release> <query name>...
 *   node report.mjs env:<VARIABLE> <apps/api of the release> [--expect <file>] <query name>...
 *
 * `env:<VARIABLE>` names the environment variable that holds the database's
 * address, so the address is never on a command line. The PGlite and postgres
 * packages are the release's own (its apps/api node_modules), so a folder is
 * always opened by the version that wrote it. Always prints the baseline, then
 * each named query. A query on a table the release does not have yet prints
 * its error and goes on. One JSON line per query. Errors never carry the
 * address: a connection failure prints its code alone.
 *
 * `--expect <file>` compares production's counts (the query `production`,
 * which it adds) with the file (scripts/rehearse/production.json) and
 * prints one more line, `expect`, with every mismatch.
 */

import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const [folder, api, ...rest] = process.argv.slice(2)
if (folder === undefined || api === undefined) {
  console.error(
    'usage: node report.mjs <pglite folder | env:VARIABLE> <apps/api> [--expect <file>] <query>...',
  )
  process.exit(2)
}
const expectAt = rest.indexOf('--expect')
const expectFile = expectAt === -1 ? undefined : rest[expectAt + 1]
const names =
  expectAt === -1 ? rest : rest.filter((_, index) => index !== expectAt && index !== expectAt + 1)
if (expectFile !== undefined && !names.includes('production')) names.push('production')

const baseline = {
  meta: `SELECT engine, seq, typed_seq, shape, epoch, importing FROM store_meta WHERE id = 1`,
  upgrades: `SELECT name FROM store_upgrades ORDER BY applied_at, name`,
  migrations: `SELECT count(*)::int AS applied FROM drizzle.__drizzle_migrations`,
  invalid: `SELECT indexrelid::regclass::text AS invalid_index FROM pg_index WHERE NOT indisvalid`,
}

/* The plan's queries, by release; each returns few rows. */
const queries = {
  billing: `SELECT body->>'billing' AS billing, count(*)::int FROM memberships WHERE NOT gone GROUP BY 1 ORDER BY 1`,
  identity: `SELECT count(*)::int AS verified FROM players WHERE NOT gone AND body #>> '{account,identityVerified}' = 'true'`,
  removed: `SELECT count(*)::int AS removed FROM removed_memberships WHERE NOT gone`,
  claims: `SELECT to_regclass('public.payment_claims')::text AS payment_claims`,
  p1: `SELECT to_regclass('public.people')::text AS people,
         (SELECT count(*)::int FROM information_schema.columns WHERE table_name = 'auth_user' AND column_name = 'person_id') AS person_id_column,
         (SELECT count(*)::int FROM players WHERE scope IS DISTINCT FROM COALESCE('g:' || (body #>> '{groupId}'), 'p:' || key)) AS scope_mismatch`,
  groups: `SELECT key, body->>'name' AS name FROM groups WHERE NOT gone AND deleted_at IS NULL ORDER BY 1`,
  shared: `SELECT m.body->>'playerId' AS player, array_agg(DISTINCT m.body->>'groupId') AS groups,
         EXISTS (SELECT 1 FROM auth_user u WHERE u.player_id = m.body->>'playerId') AS has_account
    FROM memberships m JOIN groups g ON g.key = m.body->>'groupId'
   WHERE NOT m.gone AND NOT g.gone AND g.deleted_at IS NULL
   GROUP BY 1 HAVING count(DISTINCT m.body->>'groupId') > 1`,
  accounts: `SELECT count(*)::int AS accounts, count(player_id)::int AS with_player, count(person_id)::int AS with_person FROM auth_user`,
  accountsOld: `SELECT count(*)::int AS accounts, count(player_id)::int AS with_player FROM auth_user`,
  people: `SELECT count(*)::int AS people FROM people WHERE NOT gone`,
  noGroup: `SELECT count(*)::int AS players_without_group FROM players WHERE NOT gone AND body->>'groupId' IS NULL`,
  memberships: `SELECT count(*)::int AS memberships FROM memberships WHERE NOT gone`,
  times: `SELECT count(*)::int AS total,
         count(*) FILTER (WHERE body ? 'endsAt' OR body ? 'startedAt' OR body ? 'endedAt')::int AS old_times,
         count(*) FILTER (WHERE body ? 'durationMinutes')::int AS with_duration
    FROM sessions WHERE NOT gone`,
  overall: `SELECT count(*) FILTER (WHERE body #> '{attributes}' IS NOT NULL)::int AS with_attributes,
         count(*) FILTER (WHERE body #> '{attributes,overall}' IS NOT NULL)::int AS with_overall
    FROM players WHERE NOT gone`,
  subjects: `SELECT to_regclass('public.subject_changes')::text AS subject_changes, to_regclass('public.subject_heads')::text AS subject_heads`,
  subjectsMeta: `SELECT subjects_floor, subjects_seq FROM store_meta WHERE id = 1`,
  polls: `SELECT count(*) FILTER (WHERE p.body->>'status' = 'open')::int AS open,
         count(*) FILTER (WHERE p.body->>'status' = 'open' AND s.body->>'status' = 'finished')::int AS to_close
    FROM polls p JOIN sessions s ON s.key = p.session_id WHERE NOT p.gone`,
  zone: `SELECT count(*)::int AS groups, count(*) FILTER (WHERE body ? 'timeZone')::int AS with_time_zone,
         array_agg(DISTINCT body->>'timeZone') FILTER (WHERE body ? 'timeZone') AS zones
    FROM groups WHERE NOT gone`,
  closesAt: `SELECT count(*)::int AS polls, count(*) FILTER (WHERE body ? 'closesAt')::int AS with_closes_at FROM polls WHERE NOT gone`,
  p3bBefore: `SELECT
      (SELECT count(*)::int FROM memberships WHERE NOT gone) AS memberships,
      (SELECT count(*)::int FROM removed_memberships WHERE NOT gone) AS removed,
      (SELECT count(*)::int FROM players WHERE NOT gone AND (body->>'groupId' IS NULL OR body->'standing' IS NULL)) AS loose_players,
      (SELECT count(*)::int FROM auth_user u WHERE u.person_id IS NULL AND u.player_id IS NOT NULL
         AND EXISTS (SELECT 1 FROM auth_user o WHERE o.person_id = u.player_id)) AS skipped_by_backfill,
      (SELECT count(*)::int FROM auth_user u WHERE COALESCE(u.person_id, u.player_id) IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM people p WHERE p.key = COALESCE(u.person_id, u.player_id) AND NOT p.gone)) AS no_person`,
  p3bAfter: `SELECT count(*)::int AS player_without_person FROM auth_user WHERE player_id IS NOT NULL AND person_id IS NULL`,
  /* From P3d `auth_user` has no `player_id`: the accounts as they are read from then. */
  accountsNew: `SELECT count(*)::int AS accounts, count(person_id)::int AS with_person FROM auth_user`,
  p3dAfter: `SELECT
      (SELECT count(*)::int FROM information_schema.columns WHERE table_name = 'auth_user' AND column_name = 'player_id') AS player_id_column,
      (SELECT count(*)::int FROM auth_user u WHERE u.person_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM people p WHERE p.key = u.person_id AND NOT p.gone)) AS account_dangling,
      (SELECT count(*)::int FROM players WHERE NOT gone AND body ? 'account') AS players_still_with_account`,
  /* Production's counts as production.json records them; read on
     production with this same text, in Neon's SQL editor, to refresh production.json. */
  production: `SELECT
      (SELECT count(*)::int FROM groups WHERE NOT gone) AS groups,
      (SELECT count(*)::int FROM groups WHERE NOT gone AND body ? 'timeZone') AS groups_with_time_zone,
      (SELECT count(*)::int FROM players WHERE NOT gone) AS players,
      (SELECT count(*)::int FROM players WHERE NOT gone AND body ? 'groupId') AS players_with_group,
      (SELECT count(*)::int FROM memberships WHERE NOT gone) AS memberships,
      (SELECT count(*)::int FROM removed_memberships WHERE NOT gone) AS removed_memberships,
      (SELECT count(*)::int FROM auth_user) AS accounts,
      (SELECT count(player_id)::int FROM auth_user) AS accounts_with_player,
      (SELECT count(*)::int FROM auth_user u WHERE u.player_id IS NOT NULL AND NOT EXISTS (
         SELECT 1 FROM memberships m WHERE NOT m.gone AND m.body->>'playerId' = u.player_id)) AS accounts_without_group,
      to_regclass('public.people') IS NOT NULL AS people_table,
      (SELECT count(*)::int FROM sessions WHERE NOT gone) AS sessions,
      (SELECT count(*)::int FROM sessions WHERE NOT gone AND (body ? 'endsAt' OR body ? 'startedAt' OR body ? 'endedAt')) AS sessions_old_times,
      (SELECT count(*)::int FROM sessions WHERE NOT gone AND body ? 'durationMinutes') AS sessions_with_duration,
      (SELECT count(*)::int FROM polls WHERE NOT gone AND body->>'status' = 'open') AS polls_open,
      (SELECT count(*)::int FROM polls p JOIN sessions s ON s.key = p.session_id
        WHERE NOT p.gone AND p.body->>'status' = 'open' AND s.body->>'status' = 'finished') AS polls_to_close`,
  /* The same counts once release 20 (P3d) is out: \`auth_user\` has no \`player_id\`, an account
     is its Person, and who is in a group is a Player with that group. The membership tables are
     still there, read by nothing, until release 21. */
  productionP3d: `SELECT
      (SELECT count(*)::int FROM groups WHERE NOT gone) AS groups,
      (SELECT count(*)::int FROM groups WHERE NOT gone AND body ? 'timeZone') AS groups_with_time_zone,
      (SELECT count(*)::int FROM players WHERE NOT gone) AS players,
      (SELECT count(*)::int FROM players WHERE NOT gone AND body ? 'groupId') AS players_with_group,
      (SELECT count(*)::int FROM memberships WHERE NOT gone) AS memberships,
      (SELECT count(*)::int FROM removed_memberships WHERE NOT gone) AS removed_memberships,
      (SELECT count(*)::int FROM auth_user) AS accounts,
      (SELECT count(person_id)::int FROM auth_user) AS accounts_with_person,
      (SELECT count(*)::int FROM auth_user u WHERE NOT EXISTS (
         SELECT 1 FROM players p WHERE NOT p.gone AND p.body->>'personId' = u.person_id AND p.body ? 'groupId')) AS accounts_without_group,
      to_regclass('public.people') IS NOT NULL AS people_table,
      (SELECT count(*)::int FROM people WHERE NOT gone) AS people,
      (SELECT count(*)::int FROM sessions WHERE NOT gone) AS sessions,
      (SELECT count(*)::int FROM sessions WHERE NOT gone AND (body ? 'endsAt' OR body ? 'startedAt' OR body ? 'endedAt')) AS sessions_old_times,
      (SELECT count(*)::int FROM sessions WHERE NOT gone AND body ? 'durationMinutes') AS sessions_with_duration,
      (SELECT count(*)::int FROM polls WHERE NOT gone AND body->>'status' = 'open') AS polls_open,
      (SELECT count(*)::int FROM polls p JOIN sessions s ON s.key = p.session_id
        WHERE NOT p.gone AND p.body->>'status' = 'open' AND s.body->>'status' = 'finished') AS polls_to_close`,
  /* And once release 21 (P3e) has dropped the membership tables. */
  productionP3e: `SELECT
      (SELECT count(*)::int FROM groups WHERE NOT gone) AS groups,
      (SELECT count(*)::int FROM groups WHERE NOT gone AND body ? 'timeZone') AS groups_with_time_zone,
      (SELECT count(*)::int FROM players WHERE NOT gone) AS players,
      (SELECT count(*)::int FROM players WHERE NOT gone AND body ? 'groupId') AS players_with_group,
      (SELECT count(*)::int FROM auth_user) AS accounts,
      (SELECT count(person_id)::int FROM auth_user) AS accounts_with_person,
      (SELECT count(*)::int FROM auth_user u WHERE NOT EXISTS (
         SELECT 1 FROM players p WHERE NOT p.gone AND p.body->>'personId' = u.person_id AND p.body ? 'groupId')) AS accounts_without_group,
      to_regclass('public.people') IS NOT NULL AS people_table,
      (SELECT count(*)::int FROM people WHERE NOT gone) AS people,
      (SELECT count(*)::int FROM sessions WHERE NOT gone) AS sessions,
      (SELECT count(*)::int FROM sessions WHERE NOT gone AND (body ? 'endsAt' OR body ? 'startedAt' OR body ? 'endedAt')) AS sessions_old_times,
      (SELECT count(*)::int FROM sessions WHERE NOT gone AND body ? 'durationMinutes') AS sessions_with_duration,
      (SELECT count(*)::int FROM polls WHERE NOT gone AND body->>'status' = 'open') AS polls_open,
      (SELECT count(*)::int FROM polls p JOIN sessions s ON s.key = p.session_id
        WHERE NOT p.gone AND p.body->>'status' = 'open' AND s.body->>'status' = 'finished') AS polls_to_close`,
  p3bLoose: `WITH loose AS (
  SELECT p.key,
         COALESCE(p.body->>'personId' = p.key, false)
           AND EXISTS (SELECT 1 FROM people pe WHERE pe.key = p.key AND NOT pe.gone) AS own_person
    FROM players p
   WHERE NOT p.gone AND p.body->>'groupId' IS NULL
), named AS (
  SELECT l.key FROM loose l
   WHERE EXISTS (SELECT 1 FROM players o WHERE NOT o.gone AND o.key <> l.key
                   AND jsonb_path_exists(o.body::jsonb - 'personId', '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM groups r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM memberships r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM attribute_changes r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM invites r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM sessions r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM attendances r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM teams r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM next_matches r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM team_drafts r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM tallies r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM ties r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM matches r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM match_events r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM ledger r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM payment_claims r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM attachments r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM media_files r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM media r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM media_notes r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM pools r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM competitions r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM rulings r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM competition_log r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM notices_seen r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM series r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM polls r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM competition_polls r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM vouches r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM open_calls r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM reviews r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM overrides r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM group_invitations r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM removed_memberships r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
)
SELECT count(*)::int AS loose_players,
       count(*) FILTER (WHERE own_person AND key NOT IN (SELECT key FROM named))::int AS droppable,
       count(*) FILTER (WHERE key IN (SELECT key FROM named))::int AS named,
       count(*) FILTER (WHERE NOT own_person)::int AS without_own_person
  FROM loose`,
  /* Release 19 drops the unique index on \`auth_user.player_id\`. */
  p3cAfter: `SELECT count(*)::int AS auth_user_player_index FROM pg_indexes WHERE indexname = 'auth_user_player'`,
  /* Release 21: the two membership tables are gone. */
  /* The log of links: the table exists and answers. */
  playerLinks: `SELECT to_regclass('public.player_links') IS NOT NULL AS table,
      (SELECT count(*)::int FROM player_links) AS lines`,
  /* Release 20b: the scope heads exist, and every write since kept them whole. */
  scopeHeads: `SELECT to_regclass('public.scope_heads') IS NOT NULL AS table,
      (SELECT count(*)::int FROM scope_heads) AS heads,
      (SELECT scopes_seq = seq FROM store_meta WHERE id = 1) AS whole`,
  /*
   * What each row upgrade has still to rewrite, read from the store the engine
   * writes (production's is `rows`): rehearse.ps1 runs it on every step.
   * `old-shapes.mjs` writes one of each through production's build first, so
   * the candidate's upgrade has rows of its kind; after it, every count is 0.
   * A count that a build before the change can no longer make stays 0 before
   * too: the step says so instead of claiming a proof.
   */
  oldShapes: `WITH engine AS (SELECT engine = 'rows' AS rows FROM store_meta WHERE id = 1),
  live AS (
    SELECT resource, data::jsonb AS body FROM store_rows
     WHERE NOT gone AND data IS NOT NULL AND (SELECT rows FROM engine)
    UNION ALL SELECT 'availabilities', body::jsonb FROM availabilities WHERE NOT gone AND NOT (SELECT rows FROM engine)
    UNION ALL SELECT 'photos', body::jsonb FROM photos WHERE NOT gone AND NOT (SELECT rows FROM engine)
    UNION ALL SELECT 'openCalls', body::jsonb FROM open_calls WHERE NOT gone AND NOT (SELECT rows FROM engine)
    UNION ALL SELECT 'players', body::jsonb FROM players WHERE NOT gone AND NOT (SELECT rows FROM engine)
    UNION ALL SELECT 'people', body::jsonb FROM people WHERE NOT gone AND NOT (SELECT rows FROM engine)
    UNION ALL SELECT 'sessions', body::jsonb FROM sessions WHERE NOT gone AND NOT (SELECT rows FROM engine)
  ),
  people AS (SELECT body->>'id' AS id FROM live WHERE resource = 'people'),
  players AS (SELECT body->>'id' AS id FROM live WHERE resource = 'players')
SELECT
  /* C30.15: a post that names its owner by the old name. */
  (SELECT count(*)::int FROM live WHERE resource = 'availabilities'
      AND body ? 'playerId' AND NOT body ? 'personId') AS availabilities_by_player,
  /* C30.17: a photo whose uploader is a Player that is not a Person. */
  (SELECT count(*)::int FROM live WHERE resource = 'photos'
      AND body->>'uploadedBy' IN (SELECT id FROM players)
      AND body->>'uploadedBy' NOT IN (SELECT id FROM people)) AS photos_by_player,
  /* C30.12: a call that holds its applications in an array. */
  (SELECT count(*)::int FROM live WHERE resource = 'openCalls'
      AND body ? 'applications') AS calls_with_array,
  /* C25.4, dropped from the contract by C30.18: a day that still holds a time from before the pair. */
  (SELECT count(*)::int FROM live WHERE resource = 'sessions'
      AND (body ? 'endsAt' OR body ? 'startedAt' OR body ? 'endedAt')) AS sessions_with_old_times`,
  p3eAfter: `SELECT
      (to_regclass('public.memberships') IS NOT NULL)::int AS memberships_table,
      (to_regclass('public.removed_memberships') IS NOT NULL)::int AS removed_memberships_table`,
}

const require = createRequire(join(api, 'package.json'))
const db = folder.startsWith('env:')
  ? await openPostgres(folder.slice('env:'.length))
  : await openLocal(folder)

async function openLocal(path) {
  const { PGlite } = await import(pathToFileURL(require.resolve('@electric-sql/pglite')).href)
  const local = await PGlite.create(path)
  return { query: async (text) => (await local.query(text)).rows, close: () => local.close() }
}

async function openPostgres(variable) {
  const url = process.env[variable]
  if (url === undefined || url === '') {
    console.error(`${variable} is not set`)
    process.exit(2)
  }
  const { default: postgres } = await import(pathToFileURL(require.resolve('postgres')).href)
  const sql = postgres(url, {
    max: 1,
    idle_timeout: 0,
    connect_timeout: 30,
    onnotice: () => undefined,
  })
  /* Each query in a READ ONLY transaction: the server refuses any write the text could hold. */
  return {
    query: async (text) => [...(await sql.begin('read only', (tx) => tx.unsafe(text)))],
    close: () => sql.end({ timeout: 5 }),
  }
}

/* What an error may print: Postgres's own message, never the address it was opened with. */
function said(error) {
  if (!(error instanceof Error)) return String(error)
  const code = 'code' in error ? String(error.code) : ''
  return /^E[A-Z]+$/.test(code) ? `connection failed (${code})` : error.message
}

const seen = {}
async function run(name, text) {
  try {
    const rows = await db.query(text)
    seen[name] = rows
    console.log(JSON.stringify({ query: name, rows }))
  } catch (error) {
    console.log(JSON.stringify({ query: name, error: said(error) }))
  }
}

/* Each expected count against what the copy holds now; a query that failed is a mismatch. */
function compare(expected) {
  const meta = seen.meta?.[0]
  const counts = (seen.production ?? seen.productionP3d ?? seen.productionP3e)?.[0]
  const now = {
    engine: meta?.engine,
    shape: meta?.shape,
    migrations: seen.migrations?.[0]?.applied,
    upgrades: seen.upgrades?.length,
    invalidIndexes: seen.invalid?.length,
    ...counts,
  }
  const mismatches = []
  for (const [key, value] of Object.entries(expected.counts)) {
    if (now[key] !== value) mismatches.push({ key, expected: value, found: now[key] ?? null })
  }
  return mismatches
}

try {
  for (const [name, text] of Object.entries(baseline)) await run(name, text)
  for (const name of names) {
    const text = queries[name]
    if (text === undefined) console.log(JSON.stringify({ query: name, error: 'no such query' }))
    else await run(name, text)
  }
  if (expectFile !== undefined) {
    const expected = JSON.parse(await readFile(expectFile, 'utf8'))
    console.log(
      JSON.stringify({ query: 'expect', read: expected.read, mismatches: compare(expected) }),
    )
  }
} finally {
  await db.close()
}
