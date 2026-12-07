import { prototypeEnabled } from '@/lib/data/prototype'
import type * as Reporter from './reporter'

/*
 * The browser's half of error reporting, as it sits in the first script:
 * only listeners that hold on to what happens until the reporter itself
 * (`reporter.ts`, which batches and sends) is loaded, after the page is
 * interactive and the browser is idle. A build on the prototype reports
 * nothing: there is no server to report to.
 */

/** Something the page did not handle, and where it was caught. */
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

/**
 * Listen for what the page does not handle, and load the reporter once the
 * browser is idle. `routeOf` names the current route as a pattern
 * (`/app/$groupId/`), never as the address with its ids. Safe to call again.
 */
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

/** What an error boundary caught: React does not tell `window` about it. */
export function reportCaught(error: unknown): void {
  if (prototypeEnabled || typeof window === 'undefined') return
  hand({ error, source: 'boundary' })
}
