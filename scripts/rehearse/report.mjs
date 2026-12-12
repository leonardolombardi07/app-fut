#!/usr/bin/env node
/*
 * The release plan's read-only SQL (docs/release-plan.md), run on the local
 * rehearsal's PGlite folder while no API holds it (PGlite is one process).
 *
 *   node report.mjs <pglite folder> <apps/api of the release> <query name>...
 *
 * The PGlite package is the release's own (its apps/api node_modules), so a
 * folder is always opened by the version that wrote it. Always prints the
 * baseline, then each named query. A query on a table the release does not
 * have yet prints its error and goes on. One JSON line per query.
 */

import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const [folder, api, ...names] = process.argv.slice(2)
if (folder === undefined || api === undefined) {
  console.error('usage: node report.mjs <pglite folder> <apps/api> <query>...')
  process.exit(2)
}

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
      (SELECT count(*)::int FROM auth_user u WHERE NOT EXISTS (SELECT 1 FROM people p WHERE p.key = u.person_id AND NOT p.gone)) AS account_without_person,
      (SELECT count(*)::int FROM players WHERE NOT gone AND body ? 'account') AS players_still_with_account`,
}

const require = createRequire(join(api, 'package.json'))
const { PGlite } = await import(pathToFileURL(require.resolve('@electric-sql/pglite')).href)
const db = await PGlite.create(folder)

async function run(name, text) {
  try {
    const { rows } = await db.query(text)
    console.log(JSON.stringify({ query: name, rows }))
  } catch (error) {
    console.log(
      JSON.stringify({
        query: name,
        error: error instanceof Error ? error.message : String(error),
      }),
    )
  }
}

for (const [name, text] of Object.entries(baseline)) await run(name, text)
for (const name of names) {
  const text = queries[name]
  if (text === undefined) console.log(JSON.stringify({ query: name, error: 'no such query' }))
  else await run(name, text)
}
await db.close()
