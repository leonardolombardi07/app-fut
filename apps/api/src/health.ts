import { forwardOf, type Forward } from './caller'
import { note } from './context'
import { within } from './events'
import { migrationState } from './migrations'
import { deployment } from './build'
import { observe } from './observe'
import { NotConfigured, database, text, textOrNull, whole, type Database } from './sql'
import { rowShape, upgradesRun } from './store'
import { upgrades } from './upgrades'

/*
 * `GET /api/health`: whether this deployment can reach its store, how fast,
 * how far the store has got, which build answers, and whether the database
 * and the build belong together. For an uptime check, for a person asking
 * "is it up?", and for the release job, which lets a deployment stay only
 * when it says `current`. No secrets; cached for a few seconds, so a check
 * every second costs three queries every five. Asked through the web app, it
 * is never cached: `forward` is about that one request.
 *
 * `status`:
 * - `current` (200): the database has exactly the migrations the build expects.
 * - `ahead` (200): it has more. Normal between "migrate" and "deploy" and
 *   after an Instant Rollback; the build serves.
 * - `behind` (503): it lacks one. The API answers 503 until it is applied.
 * - `unconfigured` (503): no `DATABASE_URL`. `unreachable` (503): no answer.
 *
 * Beside it: `upgrades.pending` (row upgrades of this build not yet run:
 * the build serves, the release is not finished) and `rows.writable` (false
 * when the store's rows are newer than this build reads, or while an import
 * is loading the store: it refuses writes, or while the typed tables are
 * behind and catching up fails), `engine` (`null` on a database migrated
 * but not set up; else which store serves, how far behind the typed tables
 * are, and, when they were behind, whether catching up worked), and
 * `forward` (`caller.ts`):
 * `vouched` when the web app passed the request on with the right
 * `FORWARD_SECRET` and the visitor's address, `direct` when it did not come
 * through the web app; `refused` or `noAddress` mean every visitor shares
 * one count, and the release gate fails on them.
 */

/** Longer than this and the store counts as unreachable. */
const reachWithin = 3000

/** How long health waits for the typed tables to catch up, as any request would. */
const syncWithin = 10_000

function json(status: number, body: unknown, cache: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': cache },
  })
}

async function check(forward: Forward): Promise<Response> {
  const build = { ...deployment(), forward }
  const cache = forward === 'direct' ? 'public, max-age=5, s-maxage=5' : 'no-store'
  let db: Database
  try {
    db = database()
  } catch (error) {
    if (!(error instanceof NotConfigured)) throw error
    note({ outcome: 'unavailable' })
    return json(503, { status: 'unconfigured', store: { reachable: false }, ...build }, 'no-store')
  }
  const started = performance.now()
  try {
    const migrations = await within(reachWithin, migrationState(db))
    const ms = Math.round(performance.now() - started)
    const { state, ...detail } = migrations
    if (state === 'behind') {
      note({ outcome: 'behind' })
      return json(
        503,
        { status: 'behind', store: { reachable: true, ms }, migrations: detail, ...build },
        'no-store',
      )
    }
    const [head] = await within(
      reachWithin,
      db.query('SELECT seq, epoch, shape, importing FROM store_meta WHERE id = 1'),
    )
    const run = new Set(await within(reachWithin, upgradesRun(db)))
    const { storeState, syncTyped } = await import('./typed-store')
    /* A database migrated and not yet set up has no `store_meta` row: nothing serves yet, and health says so. */
    let engine = head ? await within(reachWithin, storeState(db)) : null
    /* Behind: catch up as any request would (a failing sync is tried at most every 30 s), and say how it went. */
    let sync: { ok: true; rows: number } | { ok: false; error: string } | undefined
    if (engine !== null && engine.engine === 'typed' && engine.behind > 0) {
      try {
        sync = { ok: true, rows: (await within(syncWithin, syncTyped())).rows }
      } catch (error) {
        sync = { ok: false, error: error instanceof Error ? error.message.slice(0, 200) : 'failed' }
      }
      engine = await within(reachWithin, storeState(db))
    }
    const caughtUp = engine === null || engine.behind === 0
    const stored = head ? whole(head, 'shape') : null
    /* An import that began and has not finished: nothing else writes until it does. */
    const importing = head ? textOrNull(head, 'importing') !== null : false
    return json(
      200,
      {
        status: state,
        store: { reachable: true, ms },
        seq: head ? whole(head, 'seq') : null,
        epoch: head ? text(head, 'epoch') : null,
        migrations: detail,
        upgrades: {
          pending: upgrades.map((upgrade) => upgrade.name).filter((name) => !run.has(name)),
        },
        rows: {
          stored,
          reads: rowShape.reads,
          writes: rowShape.writes,
          writable: stored !== null && stored <= rowShape.reads && !importing && caughtUp,
        },
        importing,
        /* Which store serves, and whether the typed tables have caught up with the last write. */
        engine: engine === null ? null : { ...engine, ...(sync === undefined ? {} : { sync }) },
        ...build,
      },
      cache,
    )
  } catch (error) {
    /* On stdout with the request; not in `store_events`, which lives in the store that failed. */
    note({ outcome: 'unavailable', error })
    return json(503, { status: 'unreachable', store: { reachable: false }, ...build }, 'no-store')
  }
}

export function handleHealth(request: Request): Promise<Response> {
  return observe(request, () => check(forwardOf(request)))
}
