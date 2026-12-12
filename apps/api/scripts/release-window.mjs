#!/usr/bin/env node
/*
 * The release window of W26 (docs/operations.md, "The release window"): production's
 * build keeps the public address while the two hops migrate the store under it, so
 * for that time it must write nothing the hops would strand.
 *
 *   node scripts/release-window.mjs status    what the store says; changes nothing
 *   node scripts/release-window.mjs close     before hop 1's first migration
 *   node scripts/release-window.mjs reopen    the way back, only before hop 1's first migration
 *   node scripts/release-window.mjs finish    after hop 2 dropped auth_user.player_id
 *
 * `close`, in one transaction under the store's write lock:
 * - first a trigger on `auth_user` refuses any change to an account's player.
 *   Production's build links an account outside the store (a claim, a rebind, a
 *   sign-up), in `player_id`, which hop 1's backfill copies once and hop 2 drops;
 *   a link made between the two would answer 200 and be lost;
 * - then the store's shape goes up to 11, hop 1's. Production's build reads up
 *   to 4, so it answers 503 `outdated` to every store write before writing.
 *   Without this, a row written after an upgrade has passed its table would stay
 *   in the old shape.
 * The shape it found is kept in the trigger function's comment, for `reopen`.
 *
 * `close` refuses, changing nothing, while someone without an account has ties to
 * more than one live group: hop 1's fold (dedc8211, `20261211_person_player`)
 * refuses that person, writing nothing, after hop 1 has migrated, which would
 * leave the store closed with no way back but a restore. Counted as the fold
 * counts it (a membership, a removed membership or a day as a visitor, in a group
 * not deleted; "no account" from the player's own row), under the same lock as
 * the closing, so no tie can land between the count and the close.
 *
 * The trigger reads `player_id` through `to_jsonb`, so it holds no dependency on
 * the column: hop 2's DROP COLUMN goes through, and from then on it lets every
 * write pass. `finish` removes it. It is not a row upgrade's job: upgrades
 * change rows, run before the candidate is promoted, and know nothing of
 * the window.
 *
 * It connects as scripts/migrate.mjs does: `DATABASE_URL_UNPOOLED`, or a
 * `pglite://` folder named by `DATABASE_URL`. It prints one JSON line per
 * finding, counts and names only, never the address: `window.closed`, `window.reopened`,
 * `window.finished` (each with `already` when there was nothing to do), then
 * `window.status` with `closed`; or `window.refused`, and exit 1.
 */

import { mkdir } from 'node:fs/promises'

/** The store's write lock (`src/store.ts`): no store write is half-way while this runs. */
const writeLock = 734_211
/** The migrator's lock (`scripts/migrate.mjs`): no migration runs meanwhile. */
const migrationLock = 734_212
/** Production's last migration (73e808bf): the store `close` expects to find. */
const productionLast = '20261208074004_validate_typed_checks'
/** The highest shape production's build writes (73e808bf `rowShape.writes` is 1, reads 4). */
const productionShape = 4
/** Hop 1's shape (dedc8211 `rowShape.writes`): above what production reads, within what hop 1 reads. */
const closedShape = 11
const guard = 'release_window_account'
const trigger = 'release_window'

function line(event, fields = {}) {
  console.log(JSON.stringify({ time: new Date().toISOString(), event, ...fields }))
}

/** A refusal this script found itself: its text holds no data. */
class Refused extends Error {}

/** A message without the connection string a driver may have put in it. */
function messageOf(error) {
  const text = error instanceof Error ? error.message : String(error)
  return text.replace(/postgres(ql)?:\/\/\S+/g, 'postgres://...')
}

async function connect() {
  const pooled = process.env.DATABASE_URL ?? ''
  if (pooled.startsWith('pglite://')) {
    const path = pooled.slice('pglite://'.length)
    const { PGlite } = await import('@electric-sql/pglite')
    await mkdir(path, { recursive: true })
    const local = await PGlite.create(path)
    return {
      query: async (text, params = []) => (await local.query(text, params)).rows,
      close: () => local.close(),
    }
  }
  const direct = process.env.DATABASE_URL_UNPOOLED ?? ''
  if (direct === '') throw new Refused('DATABASE_URL_UNPOOLED is not set')
  if (/-pooler\./.test(direct)) throw new Refused('DATABASE_URL_UNPOOLED names a pooled endpoint')
  const { default: postgres } = await import('postgres')
  const sql = postgres(direct, {
    max: 1,
    idle_timeout: 0,
    connect_timeout: 30,
    onnotice() {
      /* "already exists, skipping" is not news. */
    },
  })
  return {
    query: (text, params = []) => sql.unsafe(text, params),
    close: () => sql.end({ timeout: 5 }),
  }
}

/** Everything the commands decide on, read in one go. */
async function stateOf(db) {
  const [meta] = await db.query('SELECT shape FROM store_meta WHERE id = 1')
  const [record] = await db.query(
    `SELECT 1 AS found FROM information_schema.tables
     WHERE table_schema = 'drizzle' AND table_name = '__drizzle_migrations'`,
  )
  const names = record
    ? (await db.query('SELECT name FROM "drizzle"."__drizzle_migrations"')).map((row) => row.name)
    : []
  const columns = (
    await db.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'auth_user'
         AND column_name IN ('player_id', 'person_id')`,
    )
  ).map((row) => row.column_name)
  const [kept] = await db.query(
    `SELECT obj_description(p.oid, 'pg_proc') AS note FROM pg_proc p
     JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = $1`,
    [guard],
  )
  const [armed] = await db.query(
    `SELECT 1 AS found FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
     WHERE c.relname = 'auth_user' AND t.tgname = $1 AND NOT t.tgisinternal`,
    [trigger],
  )
  let note
  try {
    note = kept?.note ? JSON.parse(kept.note) : null
  } catch {
    /* A comment someone else wrote: no shape was kept. */
    note = null
  }
  return {
    shape: meta === undefined ? null : Number(meta.shape),
    hasProductionLast: names.includes(productionLast),
    /* Drizzle's names start with their timestamp: later than production's means a hop ran. */
    later: names.filter((name) => name > productionLast).length,
    playerId: columns.includes('player_id'),
    personId: columns.includes('person_id'),
    guard: kept !== undefined,
    trigger: armed !== undefined,
    shapeBefore: typeof note?.shapeBefore === 'number' ? note.shapeBefore : null,
  }
}

function report(state) {
  line('window.status', {
    closed: state.guard && state.trigger,
    shape: state.shape,
    shapeBefore: state.shapeBefore,
    laterMigrations: state.later,
    authUserPlayerId: state.playerId,
    authUserPersonId: state.personId,
  })
}

/** One transaction, under both locks: nothing writes the store or migrates meanwhile. */
async function locked(db, work) {
  const [lock] = await db.query('SELECT pg_try_advisory_lock($1::bigint) AS locked', [
    migrationLock,
  ])
  if (lock?.locked !== true) throw new Refused('a migration is running: try again when it is done')
  try {
    await db.query('BEGIN')
    try {
      await db.query('SELECT pg_advisory_xact_lock($1::bigint)', [writeLock])
      const done = await work(await stateOf(db))
      await db.query('COMMIT')
      return done
    } catch (error) {
      await db.query('ROLLBACK')
      throw error
    }
  } finally {
    await db.query('SELECT pg_advisory_unlock($1::bigint)', [migrationLock])
  }
}

/**
 * Players hop 1's fold cannot fold: no account and ties to more than one live
 * group (`packages/mocks/src/fold.ts` at dedc8211). Read on production's tables.
 */
async function guestsInTwoGroups(db) {
  const [row] = await db.query(`
    WITH ties AS (
      SELECT player_id, group_id FROM memberships WHERE NOT gone
      UNION SELECT body->>'playerId', group_id FROM removed_memberships WHERE NOT gone
      UNION SELECT player_id, group_id FROM attendances WHERE NOT gone
    )
    SELECT count(*)::int AS guests FROM (
      SELECT t.player_id
        FROM ties t
        JOIN players p ON p.key = t.player_id AND NOT p.gone
       WHERE p.body->>'groupId' IS NULL
         AND COALESCE(p.body #>> '{account,kind}', '') <> 'claimed'
         AND NOT EXISTS (SELECT 1 FROM groups g WHERE g.key = t.group_id AND g.deleted_at IS NOT NULL)
       GROUP BY t.player_id
      HAVING count(DISTINCT t.group_id) > 1
    ) shared`)
  return row?.guests ?? 0
}

async function close(db) {
  await locked(db, async (state) => {
    if (state.guard && state.trigger && state.shape !== null && state.shape >= closedShape) {
      line('window.closed', { already: true, shape: state.shape })
      return
    }
    if (state.shape === null) throw new Refused('the store has no store_meta row')
    if (!state.hasProductionLast || state.later > 0)
      throw new Refused(
        `the migrations are not production's (last ${productionLast}; ${state.later} later recorded)`,
      )
    if (state.shape > productionShape)
      throw new Refused(
        `the store's shape is ${state.shape}, above production's ${productionShape}`,
      )
    if (!state.playerId || state.personId)
      throw new Refused("auth_user is not production's (player_id kept, no person_id)")
    if (state.guard || state.trigger) throw new Refused('half a closure is there: run reopen first')
    const guests = await guestsInTwoGroups(db)
    if (guests > 0)
      throw new Refused(
        `${guests} player(s) without an account are tied to more than one live group: hop 1's fold would refuse them after migrating`,
      )
    /* The trigger first: once it is in, no account changes its player, whatever comes next. */
    await db.query(`
      CREATE FUNCTION ${guard}() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF COALESCE(to_jsonb(NEW) -> 'player_id', 'null'::jsonb) IS DISTINCT FROM
           (CASE WHEN TG_OP = 'UPDATE' THEN COALESCE(to_jsonb(OLD) -> 'player_id', 'null'::jsonb)
                 ELSE 'null'::jsonb END) THEN
          RAISE EXCEPTION 'release window: an account cannot change its player now';
        END IF;
        RETURN NEW;
      END $$`)
    await db.query(
      `COMMENT ON FUNCTION ${guard}() IS '${JSON.stringify({ shapeBefore: state.shape })}'`,
    )
    await db.query(
      `CREATE TRIGGER ${trigger} BEFORE INSERT OR UPDATE ON auth_user
       FOR EACH ROW EXECUTE FUNCTION ${guard}()`,
    )
    await db.query('UPDATE store_meta SET shape = $1 WHERE id = 1', [closedShape])
    line('window.closed', { already: false, shapeBefore: state.shape, shape: closedShape })
  })
}

async function reopen(db) {
  await locked(db, async (state) => {
    if (!state.guard && !state.trigger) {
      line('window.reopened', { already: true, shape: state.shape })
      return
    }
    if (state.later > 0)
      throw new Refused(
        `${state.later} migration(s) after production's are recorded: there is no way back, only forward`,
      )
    if (state.shapeBefore === null) throw new Refused('the shape before the window was not kept')
    if (state.shape !== closedShape)
      throw new Refused(`the store's shape is ${state.shape}, not the window's ${closedShape}`)
    await db.query('UPDATE store_meta SET shape = $1 WHERE id = 1', [state.shapeBefore])
    await db.query(`DROP TRIGGER IF EXISTS ${trigger} ON auth_user`)
    await db.query(`DROP FUNCTION IF EXISTS ${guard}()`)
    line('window.reopened', { already: false, shape: state.shapeBefore })
  })
}

async function finish(db) {
  await locked(db, async (state) => {
    if (!state.guard && !state.trigger) {
      line('window.finished', { already: true, shape: state.shape })
      return
    }
    if (state.playerId)
      throw new Refused('auth_user.player_id is still there: hop 2 has not run, the trigger stays')
    await db.query(`DROP TRIGGER IF EXISTS ${trigger} ON auth_user`)
    await db.query(`DROP FUNCTION IF EXISTS ${guard}()`)
    line('window.finished', { already: false, shape: state.shape })
  })
}

const actions = { status: null, close, reopen, finish }
const action = process.argv[2] ?? 'status'
if (!Object.hasOwn(actions, action)) {
  line('window.refused', { error: `unknown command ${action}: status, close, reopen or finish` })
  process.exit(1)
}
let db
try {
  db = await connect()
  const run = actions[action]
  if (run !== null) await run(db)
  report(await stateOf(db))
} catch (error) {
  line('window.refused', { error: messageOf(error) })
  process.exitCode = 1
} finally {
  await db?.close()
}
