import { prototypeEnabled } from '@/lib/data/prototype'
import type * as Reporter from './reporter'

/*
 * In the first script: only listeners that hold on to what happens until the
 * reporter (`reporter.ts`) is loaded, when the browser is idle. A build on the
 * prototype reports nothing: there is no server to report to.
 */

export type Caught = { error: unknown; source: 'error' | 'rejection' | 'boundary' }

/** At most this many are held before the reporter arrives; the rest would be the same story. */
const holdAtMost = 10
const held: Caught[] = []
let loading: Promise<typeof Reporter> | undefined
let started = false

function hand(caught: Caught): void {
  if (loading === undefined) {
    if (held.length < holdAtMost) held.push(caught)
    return
  }
  loading.then(
    (reporter) => {
      reporter.report(caught)
    },
    () => undefined,
  )
}

function onError(event: ErrorEvent): void {
  const error: unknown = event.error
  hand({ error: error ?? event.message, source: 'error' })
}

function onRejection(event: PromiseRejectionEvent): void {
  const reason: unknown = event.reason
  hand({ error: reason, source: 'rejection' })
}

/** `routeOf` names the route as a pattern, never as the address with its ids. Safe to call again. */
export function startTelemetry(routeOf: () => string | null): void {
  if (prototypeEnabled || typeof window === 'undefined' || started) return
  started = true
  window.addEventListener('error', onError)
  window.addEventListener('unhandledrejection', onRejection)
  function begin() {
    loading = import('./reporter')
    loading.then(
      (reporter) => {
        reporter.start(routeOf, held.splice(0))
      },
      () => undefined,
    )
  }
  if ('requestIdleCallback' in window) window.requestIdleCallback(begin, { timeout: 5000 })
  else setTimeout(begin, 3000)
}

/** What the data layer counted on this page, taken once as the page goes. */
export type CountedReport = { kind: 'data'; route?: string | null }

let counted: (() => CountedReport | undefined) | undefined

/**
 * The data layer's counters (`subjects/counters.ts`): the reporter takes
 * them as the page goes and sends them in a batch of their own.
 */
export function countWith(take: () => CountedReport | undefined): void {
  counted = take
}

/** For the reporter: the counters, if anything counts. */
export function takeCounted(): CountedReport | undefined {
  return counted?.()
}

/** What an error boundary caught: React does not tell `window` about it. */
export function reportCaught(error: unknown): void {
  if (prototypeEnabled || typeof window === 'undefined') return
  hand({ error, source: 'boundary' })
}
