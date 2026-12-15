import { createHash } from 'node:crypto'
import { callerAddress, isPageQuery } from './caller'
import { describeError, note, writeLine } from './context'
import { database } from './sql'

/*
 * How many requests of one kind a caller may make a minute, counted in
 * Postgres (`store_limits`) so every instance shares the count: a fixed
 * window per minute, one upsert per counted request (docs/backend.md,
 * "Rate limits"). A signed-in caller is counted by account, anyone else by
 * address (kept as a hash). Each kind has its own budget, so polling the
 * change feed never spends what commands need.
 *
 * The named queries the web app asks while rendering a page (a link preview,
 * a share picture), vouched for with its secret (`isPageQuery`), count apart
 * and higher: a chat app's crawler fetches many pages from few addresses,
 * and over the anonymous budget would get the generic preview and no picture.
 *
 * A limiter that cannot count lets the request through and says so in the
 * log (`limit.failed`): it guards capacity, and a broken count must not take
 * the app down with it. Sign-in's own limits (`auth.ts`) stay closed.
 */

/** What is counted apart: each has a budget for an account and one for an address. */
export type LimitKind =
  'commands' | 'lists' | 'feed' | 'uploads' | 'queries' | 'pages' | 'mcp' | 'claims' | 'subjects'

type Budget = { person: number; address: number }

/**
 * Requests a minute, derived from what the web app sends on a busy match day
 * (docs/backend.md, "Rate limits", has the sums). An address is shared by
 * everyone behind one carrier NAT or a field's Wi-Fi, so its budgets for what
 * a visitor reads are higher than a person's; it sends no commands at all.
 */
export const defaultBudgets: Readonly<Record<LimitKind, Budget>> = {
  commands: { person: 180, address: 60 },
  lists: { person: 600, address: 2400 },
  feed: { person: 300, address: 1200 },
  uploads: { person: 30, address: 10 },
  queries: { person: 600, address: 300 },
  pages: { person: 300, address: 300 },
  mcp: { person: 120, address: 30 },
  claims: { person: 10, address: 10 },
  /*
   * One subjects request replaces a page's lists (27 on the players screen):
   * opening the app, a day or a championship, and a "since" after a signal.
   */
  subjects: { person: 300, address: 1200 },
}

/** The environment variable that overrides a kind's budgets: `RATE_LIMIT_FEED=300,1200`. */
export function budgetVariable(kind: LimitKind): string {
  return `RATE_LIMIT_${kind.toUpperCase()}`
}

/** Variables already warned about, by their value: a bad one is said once per instance. */
const warned = new Set<string>()

function budgetOf(kind: LimitKind): Budget {
  const fallback = defaultBudgets[kind]
  const name = budgetVariable(kind)
  const given = process.env[name]
  if (given === undefined || given.trim() === '') return fallback
  const match = /^\s*(\d+)\s*,\s*(\d+)\s*$/.exec(given)
  if (match) return { person: Number(match[1]), address: Number(match[2]) }
  if (!warned.has(`${name}=${given}`)) {
    warned.add(`${name}=${given}`)
    writeLine({ level: 'warn', event: 'limit.config', variable: name, used: 'default' })
  }
  return fallback
}

/** `RATE_LIMITS=off` counts nothing. Read per request, so a deployment turns it with a variable. */
export function limitsOn(): boolean {
  return process.env.RATE_LIMITS !== 'off'
}

/*
 * Callers known to be over, until their window ends, per instance: a flood
 * stops costing an upsert per request once it was refused here. Another
 * instance counts on in the table, which still decides.
 */
const overUntil = new Map<string, number>()
const rememberAtMost = 10_000

function rememberOver(caller: string, seconds: number): void {
  if (overUntil.size >= rememberAtMost) {
    const now = Date.now()
    for (const [key, until] of overUntil) if (until <= now) overUntil.delete(key)
    if (overUntil.size >= rememberAtMost) overUntil.clear()
  }
  overUntil.set(caller, Date.now() + seconds * 1000)
}

function stillOver(caller: string): number | null {
  const until = overUntil.get(caller)
  if (until === undefined) return null
  const left = Math.ceil((until - Date.now()) / 1000)
  if (left > 0) return left
  overUntil.delete(caller)
  return null
}

/** When a failure was last written: at most one line a minute per instance. */
let failureSaidAt = 0

function failedOpen(kind: string, error: unknown): null {
  const now = Date.now()
  if (now - failureSaidAt >= 60_000) {
    failureSaidAt = now
    writeLine({ level: 'error', event: 'limit.failed', kind, error: describeError(error) })
  }
  return null
}

function kindOf(request: Request, kind: LimitKind): LimitKind {
  return isPageQuery(request) ? 'pages' : kind
}

/** What a count is kept under: the kind and the account, or the address's hash. Null when unknown. */
function callerKey(request: Request, actor: string | null, kind: LimitKind): string | null {
  try {
    return `${kind}:${actor ?? `ip:${addressKey(request)}`}`
  } catch (error) {
    return failedOpen(kind, error)
  }
}

/**
 * Whether this instance already knows the caller is over for `kind`, without
 * counting: the seconds left, else null. Lets a read skip its work for a
 * caller it would refuse anyway (`countedRead` in `http.ts`).
 */
export function knownOver(request: Request, actor: string | null, kind: LimitKind): number | null {
  if (!limitsOn()) return null
  const counted = kindOf(request, kind)
  const caller = callerKey(request, actor, counted)
  if (caller === null) return null
  const seconds = stillOver(caller)
  if (seconds !== null) note({ limit: counted })
  return seconds
}

/**
 * Count this request against the caller's minute for `kind`. Answers the
 * seconds to wait when the caller is over, else null; never throws (a count
 * that fails is null, logged). `actor` is the signed-in player, or null for
 * an address. A page query (`isPageQuery`) is counted as `pages` whatever
 * `kind` says.
 */
export async function overLimit(
  request: Request,
  actor: string | null,
  kind: LimitKind,
  /** How many it counts as: a batch of commands counts each. */
  weight = 1,
): Promise<number | null> {
  if (!limitsOn()) return null
  const counted = kindOf(request, kind)
  const caller = callerKey(request, actor, counted)
  if (caller === null) return null
  const budget = budgetOf(counted)
  const limit = actor === null ? budget.address : budget.person
  const known = stillOver(caller)
  if (known !== null) {
    note({ limit: counted })
    return known
  }
  try {
    const [record] = await database().query(
      `INSERT INTO store_limits (caller, window_start, count)
       VALUES ($1, date_trunc('minute', now()), $2::integer)
       ON CONFLICT (caller, window_start) DO UPDATE SET count = store_limits.count + $2::integer
       RETURNING count, 60 - extract(second FROM now())::integer AS left_seconds`,
      [caller, weight],
    )
    const count = Number(record?.count ?? 0)
    if (count === weight && Math.random() < 0.01) sweepLater()
    if (count <= limit) return null
    const seconds = Math.max(1, Number(record?.left_seconds ?? 60))
    rememberOver(caller, seconds)
    note({ limit: counted })
    return seconds
  } catch (error) {
    return failedOpen(counted, error)
  }
}

/**
 * The answer to a request over its budget, once its body is read and
 * dropped: a Node server that answers before reading the body resets the
 * connection, and the web app's forward then loses the next request on it
 * (seen locally with a 1.5 MB upload). On Vercel the body has already
 * arrived whole (4.5 MB at most), so reading it costs little.
 */
export async function limitedAnswer(request: Request, seconds: number): Promise<Response> {
  if (request.body !== null && !request.bodyUsed) await request.arrayBuffer().catch(() => undefined)
  return limitedResponse(seconds)
}

/** What a `limited` refusal says: `retryAfterIn` reads the seconds back for the header. */
export function limitedMessage(seconds: number): string {
  return `Too many requests: retry in ${String(seconds)} s`
}

/** The seconds a `limited` refusal's message names, for `Retry-After`. */
export function retryAfterIn(message: string): number | undefined {
  const found = /retry in (\d+) s$/.exec(message)
  return found ? Number(found[1]) : undefined
}

/** The answer to a request over its budget: 429, `limited`, and when to try again. */
export function limitedResponse(seconds: number): Response {
  /* Never kept in `store_events`: a flood would write a row per request it sends. */
  note({ outcome: 'limited', durable: false })
  return new Response(
    JSON.stringify({
      error: { code: 'limited', message: limitedMessage(seconds) },
    }),
    {
      status: 429,
      headers: {
        'content-type': 'application/json',
        'cache-control': 'no-store',
        'retry-after': String(seconds),
      },
    },
  )
}

/** The old windows, cleared off the request's path: nothing waits for it, a failure is logged. */
function sweepLater(): void {
  clearOld().catch((error: unknown) => {
    writeLine({ level: 'warn', event: 'limit.sweep', error: describeError(error) })
  })
}

/** What no count looks at any more: a minute's after ten minutes, an hour's or a day's after two days. */
async function clearOld(): Promise<void> {
  await database().query(
    `DELETE FROM store_limits
     WHERE (window_start < now() - interval '10 minutes' AND caller NOT LIKE 'w:%')
        OR window_start < now() - interval '2 days'`,
  )
}

/** The address a count is kept under: a hash, never the address. */
export function addressKey(request: Request): string {
  return createHash('sha256').update(callerAddress(request)).digest('base64url').slice(0, 22)
}

/**
 * One more against a named count, kept per `unit` (a minute, an hour, a day)
 * in the same table: `who` is an address key or `all`. Answers the count so
 * far in this window and the seconds left in it. Throws when the store does:
 * its callers decide whether that refuses (`overCount` does not).
 */
export async function countOne(
  name: string,
  who: string,
  unit: 'minute' | 'hour' | 'day',
): Promise<{ count: number; leftSeconds: number }> {
  const [record] = await database().query(
    `INSERT INTO store_limits (caller, window_start, count)
     VALUES ($1, date_trunc($2, now()), 1)
     ON CONFLICT (caller, window_start) DO UPDATE SET count = store_limits.count + 1
     RETURNING count,
       extract(epoch FROM date_trunc($2, now()) + ('1 ' || $2)::interval - now())::integer AS left_seconds`,
    [`w:${unit}:${name}:${who}`, unit],
  )
  const count = Number(record?.count ?? 0)
  if (count === 1 && Math.random() < 0.01) sweepLater()
  return { count, leftSeconds: Math.max(1, Number(record?.left_seconds ?? 60)) }
}

/** How far `who` is into the window `countOne` counts, without counting: 0 when nothing was. */
export async function peekOne(
  name: string,
  who: string,
  unit: 'minute' | 'hour' | 'day',
): Promise<{ count: number; leftSeconds: number }> {
  const [record] = await database().query(
    `SELECT count,
       extract(epoch FROM date_trunc($2, now()) + ('1 ' || $2)::interval - now())::integer AS left_seconds
     FROM store_limits WHERE caller = $1 AND window_start = date_trunc($2, now())`,
    [`w:${unit}:${name}:${who}`, unit],
  )
  return {
    count: Number(record?.count ?? 0),
    leftSeconds: Math.max(1, Number(record?.left_seconds ?? 60)),
  }
}

/**
 * `countOne`, as a limit: the seconds to wait when it is over `max`, else
 * null, and null (logged) when it cannot count. Used where a per-minute
 * budget is not the right shape: OAuth's registration, authorize and token
 * endpoints (`oauth-http.ts`), counted per address. A total over everyone is
 * never a limit there: anyone could spend it and shut everyone else out, so
 * it is only logged.
 */
export async function overCount(
  name: string,
  who: string,
  max: number,
  unit: 'minute' | 'hour' | 'day',
): Promise<number | null> {
  /* Not under `RATE_LIMITS=off`: lifting the app's budgets must not open OAuth's to guessing. */
  try {
    const { count, leftSeconds } = await countOne(name, who, unit)
    return count > max ? leftSeconds : null
  } catch (error) {
    return failedOpen(name, error)
  }
}
