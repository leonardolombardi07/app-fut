import { deployment, developmentBuild } from './build'
import type * as Sentry from './sentry'

/*
 * Server failures to Sentry (`sentry.ts`), when `SENTRY_DSN` is set. Kept
 * small and free of the SDK: the SDK is loaded the first time something
 * fails, the send is never awaited by the request, and a Sentry that does not
 * answer costs the request nothing. A development build (`pnpm local`) never
 * reports, whatever is set.
 */

export type Failure = {
  requestId: string
  method: string
  /** The route as a pattern (`routePattern`), never the address as asked. */
  route: string
  status: number
  outcome: string
  /** Name, message and stack only (`describeError`), never the object itself. */
  error: { name: string; message: string; stack?: string } | undefined
  /**
   * The caller's account id (`auth_user.id`), absent when nobody is signed
   * in: Sentry's `user.id`, and nothing else of the person.
   */
  account: string | undefined
} & ReturnType<typeof deployment>

/**
 * How an entry keeps the process alive until a send is done. The Node server
 * needs nothing; a Vercel function would be frozen once its answer is sent
 * (`vercel.ts`).
 */
function nothingToKeep(): void {
  /* The Node server stays up on its own. */
}
let keepAlive: (work: Promise<unknown>) => void = nothingToKeep

export function keepAliveWith(keep: (work: Promise<unknown>) => void): void {
  keepAlive = keep
}

/** Keep the process up until `work` ends, after the answer is sent (a signal's publish). */
export function keepWorking(work: Promise<unknown>): void {
  keepAlive(work)
}

/** The same failure on the same route is sent once a minute per instance: a storm is one story. */
const quietFor = 60_000
const lastSent = new Map<string, number>()
let loading: Promise<typeof Sentry> | undefined

/** Never throws and never waits. */
export function reportFailure(what: Omit<Failure, keyof ReturnType<typeof deployment>>): void {
  try {
    const failure: Failure = { ...what, ...deployment() }
    const dsn = process.env.SENTRY_DSN
    if (developmentBuild || dsn === undefined || dsn === '') return
    const key = [
      failure.route,
      String(failure.status),
      failure.outcome,
      failure.error?.name ?? '',
      failure.error?.message.slice(0, 200) ?? '',
    ].join('|')
    const now = Date.now()
    const last = lastSent.get(key)
    if (last !== undefined && now - last < quietFor) return
    if (lastSent.size >= 500) lastSent.clear()
    lastSent.set(key, now)
    loading ??= import('./sentry')
    const work = loading.then((sentry) => sentry.send(dsn, failure)).catch(() => undefined)
    keepAlive(work)
  } catch {
    /* Reporting must never become the failure. */
  }
}
