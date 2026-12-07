import { AsyncLocalStorage } from 'node:async_hooks'
import { type ApiErrorCode } from '@repo/domain'

/*
 * What one request has done so far, carried along its async calls so the
 * database, the store and the handlers can add to it without passing it
 * around. `observe.ts` opens it, and writes it out once when the request ends.
 * Kept apart, with no imports of its own, so `sql.ts` can add to it without
 * importing what writes it.
 */

/** Who the request was made by, as far as the server could tell. */
export type Caller =
  /** A signed-in player. */
  | 'member'
  /** No session, reading one public championship. */
  | 'visitor'
  /** No session and not a visitor. */
  | 'anonymous'
  /** The operator, with `ADMIN_TOKEN`. */
  | 'operator'

/** How a request ended: `ok`, a contract refusal, or something of the server's own. */
export type Outcome =
  | 'ok'
  | ApiErrorCode
  /** A 5xx: the server failed. */
  | 'error'
  /** The store is not configured. */
  | 'unavailable'
  /** The database lacks a migration this build expects (`migrations.ts`). */
  | 'behind'
  /** A write refused by a build older than the store's rows (`rowShape` in `store.ts`). */
  | 'outdated'
  /** Too many reports from one client. */
  | 'limited'
  /** A sign-in link that is not one. */
  | 'unknownLink'

/** Facts a handler adds along the way. All optional: a request may end before any is known. */
export type Facts = {
  actor?: string | null
  caller?: Caller
  command?: string
  commandId?: string
  /** How the caller acts (`channel.ts`): the web app, the operator, or an agent. */
  channel?: 'web' | 'operator' | 'agent'
  /** For an agent: what its client calls itself, made safe (`clientLabel`). */
  client?: string
  /** A named query, by name. */
  query?: string
  /** An MCP tool, by name. */
  tool?: string
  /** The command was asked for as a dry run: nothing was stored. */
  dryRun?: boolean
  outcome?: Outcome
  /**
   * The contract's words for a refusal. Kept in `store_events` only, never on
   * stdout: a message may name something a person typed.
   */
  refusal?: string
  changeSeq?: number
  rowsChanged?: number
  /** Keep this request's refusal in `store_events` (commands and uploads; not reads). */
  durable?: boolean
  /** What was thrown, for a 5xx. */
  error?: unknown
}

export type RequestContext = {
  readonly requestId: string
  readonly traceId: string
  readonly spanId: string
  /** `performance.now()` when the request arrived. */
  readonly started: number
  readonly at: Date
  readonly method: string
  readonly route: string
  readonly clientId: string | null
  facts: Facts
  db: { queries: number; ms: number }
  lockWaitMs: number
}

export const requests = new AsyncLocalStorage<RequestContext>()

/** The request being answered, if this runs inside one. */
export function currentRequest(): RequestContext | undefined {
  return requests.getStore()
}

/** Add facts to the request being answered. Outside a request it does nothing. */
export function note(facts: Facts): void {
  const context = requests.getStore()
  if (context) Object.assign(context.facts, facts)
}

/** Count one statement and its time. */
export function noteQuery(ms: number): void {
  const context = requests.getStore()
  if (!context) return
  context.db.queries += 1
  context.db.ms += ms
}

/** Time spent waiting to be the only writer. */
export function noteLockWait(ms: number): void {
  const context = requests.getStore()
  if (context) context.lockWaitMs += ms
}

/** Milliseconds since the request arrived, whole. */
export function elapsed(context: RequestContext): number {
  return Math.round(performance.now() - context.started)
}

/** A field of a log line: nothing nested deeper than one object, nothing undefined. */
type LineValue = string | number | boolean | null | undefined | Record<string, unknown>

/**
 * One structured line on stdout: what Vercel's logs, a log drain or a vendor
 * reads. Undefined fields are left out so every line is as short as it can be.
 */
export function writeLine(fields: Record<string, LineValue>): void {
  process.stdout.write(`${JSON.stringify({ time: new Date().toISOString(), ...fields })}\n`)
}

/** What was thrown, as name, message and stack: never the object itself, which may hold anything. */
export function describeError(error: unknown): { name: string; message: string; stack?: string } {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message.slice(0, 500),
      ...(error.stack === undefined ? {} : { stack: error.stack.slice(0, 4000) }),
    }
  }
  return { name: typeof error, message: String(error).slice(0, 500) }
}
