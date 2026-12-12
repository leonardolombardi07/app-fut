import { AsyncLocalStorage } from 'node:async_hooks'
import { type ApiErrorCode } from '@repo/domain'

/*
 * Kept apart, with no imports of its own, so `sql.ts` can add to the request's
 * context without importing what writes it.
 */

export type Caller =
  | 'member'
  /** No session, reading one public championship. */
  | 'visitor'
  /** No session and not a visitor. */
  | 'anonymous'
  | 'operator'

export type Outcome =
  | 'ok'
  | ApiErrorCode
  | 'error'
  | 'unavailable'
  /** The database lacks a migration this build expects (`migrations.ts`). */
  | 'behind'
  /** A write refused by a build older than the store's rows (`rowShape` in `store.ts`). */
  | 'outdated'
  /** Sign-in is not configured here (`auth.ts`). */
  | 'noSignIn'

/** Facts a handler adds along the way. All optional: a request may end before any is known. */
export type Facts = {
  actor?: string | null
  /**
   * The signed-in account's id (`auth_user.id`), or the account whose grant
   * an agent holds. The one thing of the person Sentry is sent (`report.ts`);
   * never on stdout, where `actor` already says who.
   */
  account?: string
  caller?: Caller
  command?: string
  commandId?: string
  /** How the caller acts (`channel.ts`): the web app, the operator, or an agent. */
  channel?: 'web' | 'operator' | 'agent'
  /** For an agent: what its client calls itself, made safe (`clientLabel`). */
  client?: string
  /** A named query, by name. */
  query?: string
  /** A named query read by subject (data-loading.md section 15): answered, or `304` to a device that held it. */
  queryRead?: 'answered' | 'notModified'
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
  /** Keep this request's refusal in `store_events` (not reads). */
  durable?: boolean
  error?: unknown
  /** A step of signing in, and the way in it went by (`email`, `google`, ...): never an address. */
  signIn?: 'asked' | 'succeeded' | 'failed'
  provider?: string
  /** Which store served (docs/backend.md, "Typed store"). */
  engine?: 'rows' | 'typed' | 'scoped'
  /** A file declared for a direct upload, or sent through the API (`files.ts`), and its size in bytes. */
  upload?: 'file' | 'photo' | 'media'
  size?: number
  /** A file read from the file store: answered with a redirect to it. */
  file?: 'redirect'
  /** The scopes a write held (`*`: every write), or a reader saw. */
  scopes?: readonly string[]
  lockWaitGlobalMs?: number
  lockWaitScopesMs?: number
  /** Waiting for the head (`store_meta.seq`), the one point every typed write passes. */
  headWaitMs?: number
  /** How many times a write ran, and why it ran again (`version`, `scope`, `unique`, `deadlock`, `behind`). */
  attempts?: number
  retried?: string
  /** The scoped runner: how many times the command ran before it had all it asked for. */
  passes?: number
  /** Rows the typed tables took in from `store_rows` before answering. */
  syncedRows?: number
  /** Who read: `member` with how many groups, `visitor`, `operator`. */
  reader?: string
  /** The budget a request was counted against when it was over it (`limit.ts`). */
  limit?: string
  /** The subjects a read asked for and how each was answered (`key:whole`, `key:since`). */
  subjects?: string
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
  /** Waiting for a connection of the pool, its BEGIN included (`sql.ts`). */
  poolWaitMs: number
  /** Waiting for this instance's typed cache (`guarded` in `typed-store.ts`). */
  cacheWaitMs: number
}

export const requests = new AsyncLocalStorage<RequestContext>()

export function currentRequest(): RequestContext | undefined {
  return requests.getStore()
}

/** Outside a request it does nothing. */
export function note(facts: Facts): void {
  const context = requests.getStore()
  if (context) Object.assign(context.facts, facts)
}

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

/** Time spent waiting for a connection before a transaction's first statement. */
export function notePoolWait(ms: number): void {
  const context = requests.getStore()
  if (context) context.poolWaitMs += ms
}

/** Time spent waiting for this instance's cache while another request held it. */
export function noteCacheWait(ms: number): void {
  const context = requests.getStore()
  if (context) context.cacheWaitMs += ms
}

export function elapsed(context: RequestContext): number {
  return Math.round(performance.now() - context.started)
}

type LineValue = string | number | boolean | null | undefined | Record<string, unknown>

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
