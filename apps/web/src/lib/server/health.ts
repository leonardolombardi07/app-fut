import { note } from './context'
import { within } from './events'
import { deployment, observe } from './observe'
import { NotConfigured, database, whole, type Database } from './sql'

/*
 * `GET /api/health`: whether this deployment can reach its store, how fast,
 * how far the store has got, and which build answers. For an uptime check
 * and for a person asking "is it up?". No secrets; cached for a few seconds,
 * so a check every second costs one query every five.
 */

/** Longer than this and the store counts as unreachable. */
const reachWithin = 3000

function json(status: number, body: unknown, cache: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': cache },
  })
}

async function check(): Promise<Response> {
  const build = deployment()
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
    const [head] = await within(reachWithin, db.query('SELECT seq FROM store_meta WHERE id = 1'))
    const ms = Math.round(performance.now() - started)
    return json(
      200,
      {
        status: 'ok',
        store: { reachable: true, ms },
        seq: head ? whole(head, 'seq') : null,
        ...build,
      },
      'public, max-age=5, s-maxage=5',
    )
  } catch (error) {
    /* On stdout with the request; not in `store_events`, which lives in the store that failed. */
    note({ outcome: 'unavailable', error })
    return json(503, { status: 'unreachable', store: { reachable: false }, ...build }, 'no-store')
  }
}

export function handleHealth(request: Request): Promise<Response> {
  return observe(request, check)
}
