import { buildCommit } from '@/lib/build'
import { currentClientId, lastRequestId } from '@/lib/data/real-api'
import { toldElsewhere } from '@/lib/load-failure'
import { takeCounted, type Caught, type CountedReport } from './index'
import type * as Sentry from './sentry'

/*
 * Nothing here may throw or report itself: a failed send is dropped, and every
 * entry point is guarded.
 */

const telemetryPath = '/api/v1/telemetry'
const perPage = 20
/** Reports per request; with the caps on text it stays well under the server's limit. */
const perBatch = 5
/** Errors seldom come alone: wait a little and send them together. */
const sendAfter = 2000

type ErrorReport = {
  kind: 'error'
  source: Caught['source']
  name: string
  message: string
  stack: string | null
  route: string | null
  lastRequestId: string | null
  count: number
}

type VitalsReport = {
  kind: 'vitals'
  route: string | null
  lcp: number | null
  inp: number | null
  cls: number | null
  navigation: string | null
}

/** Noise every browser makes and nobody can act on. */
const ignored = [/ResizeObserver loop/]

let currentRoute: (() => string | null) | undefined

function routeOf(): string | null {
  try {
    return currentRoute?.()?.slice(0, 200) ?? null
  } catch {
    return null
  }
}
const queue: (ErrorReport | VitalsReport)[] = []
/** Each error once per page load: a repeat adds to its count only while it waits to be sent. */
const seen = new Map<string, ErrorReport>()
let reported = 0
let timer: ReturnType<typeof setTimeout> | undefined

function body(reports: readonly (ErrorReport | VitalsReport | CountedReport)[]): string {
  return JSON.stringify({
    clientId: currentClientId(),
    commit: buildCommit.slice(0, 64),
    viewport: `${String(window.innerWidth)}x${String(window.innerHeight)}`,
    userAgent: navigator.userAgent.slice(0, 400),
    reports,
  })
}

function post(payload: string, leaving: boolean): void {
  const sent =
    leaving &&
    typeof navigator.sendBeacon === 'function' &&
    navigator.sendBeacon(telemetryPath, new Blob([payload], { type: 'application/json' }))
  if (!sent) {
    fetch(telemetryPath, {
      method: 'POST',
      body: payload,
      headers: { 'content-type': 'application/json' },
      credentials: 'same-origin',
      keepalive: true,
    }).catch(() => undefined)
  }
}

/** Leaving: by beacon, which outlives the page. */
function flush(leaving: boolean): void {
  try {
    clearTimeout(timer)
    timer = undefined
    while (queue.length > 0) post(body(queue.splice(0, perBatch)), leaving)
  } catch {
    /* Reporting must never become the error. */
  }
}

/*
 * The data layer's counters go alone: an API from before the kind refuses
 * the whole batch, and errors and vitals must not go down with them.
 */
function flushCounted(): void {
  try {
    const counted = takeCounted()
    if (counted !== undefined) post(body([{ ...counted, route: routeOf() }]), true)
  } catch {
    /* Reporting must never become the error. */
  }
}

/*
 * Sentry gets what we keep ourselves, each error once per page load. Only a
 * production build with a DSN loads it (`pnpm dev` and `pnpm local` are dev
 * servers), and only after something failed. A screen's data that could not
 * be loaded is a network's story, not a bug: it stays ours.
 */
const sentryDsn: unknown = import.meta.env.PROD ? import.meta.env.VITE_SENTRY_DSN : undefined
let sentry: Promise<typeof Sentry> | undefined

function toSentry(caught: Caught, entry: ErrorReport): void {
  if (typeof sentryDsn !== 'string' || sentryDsn === '' || toldElsewhere(caught.error)) return
  sentry ??= import('./sentry')
  sentry.then(
    (module) => {
      module.capture(sentryDsn, {
        error: caught.error,
        source: caught.source,
        route: entry.route,
        lastRequestId: entry.lastRequestId,
        clientId: currentClientId(),
      })
    },
    () => undefined,
  )
}

function later(): void {
  timer ??= setTimeout(() => {
    flush(false)
  }, sendAfter)
}

export function report(caught: Caught): void {
  try {
    const { error, source } = caught
    const name = error instanceof Error ? error.name : 'Error'
    const message = (error instanceof Error ? error.message : String(error)).slice(0, 1000)
    if (ignored.some((pattern) => pattern.test(message))) return
    const stack =
      error instanceof Error && error.stack !== undefined ? error.stack.slice(0, 4000) : null
    const key = `${name}|${message}|${stack?.slice(0, 500) ?? ''}`
    const known = seen.get(key)
    if (known) {
      known.count += 1
      return
    }
    if (reported >= perPage) return
    reported += 1
    const entry: ErrorReport = {
      kind: 'error',
      source,
      name: name.slice(0, 200),
      message,
      stack,
      route: routeOf(),
      lastRequestId: lastRequestId() ?? null,
      count: 1,
    }
    seen.set(key, entry)
    queue.push(entry)
    later()
    toSentry(caught, entry)
  } catch {
    /* Reporting must never become the error. */
  }
}

let lcp: number | null = null
/** Each interaction's duration, by its id: the slowest of its events. */
const interactions = new Map<number, number>()
/** Layout shift in session windows: at most 1 s apart, at most 5 s long; the worst window counts. */
let cls = 0
let windowValue = 0
let windowStart = 0
let windowLast = 0

function watch(type: string, onEntries: (entries: PerformanceEntryList) => void): void {
  if (!PerformanceObserver.supportedEntryTypes.includes(type)) return
  const observer = new PerformanceObserver((list) => {
    try {
      onEntries(list.getEntries())
    } catch {
      /* A browser's odd entry is not worth an error. */
    }
  })
  /* `durationThreshold` is only read for `event`; 40 ms is the lowest it takes. */
  observer.observe({ type, buffered: true, ...(type === 'event' ? { durationThreshold: 40 } : {}) })
}

function watchVitals(): void {
  if (typeof PerformanceObserver === 'undefined') return
  watch('largest-contentful-paint', (entries) => {
    const last = entries.at(-1)
    if (last) lcp = last.startTime
  })
  watch('event', (entries) => {
    for (const entry of entries) {
      if (!('interactionId' in entry) || typeof entry.interactionId !== 'number') continue
      if (entry.interactionId === 0 || interactions.size >= 500) continue
      interactions.set(
        entry.interactionId,
        Math.max(interactions.get(entry.interactionId) ?? 0, entry.duration),
      )
    }
  })
  watch('layout-shift', (entries) => {
    for (const entry of entries) {
      if (!('value' in entry) || typeof entry.value !== 'number') continue
      if ('hadRecentInput' in entry && entry.hadRecentInput === true) continue
      const at = entry.startTime
      if (windowValue > 0 && at - windowLast < 1000 && at - windowStart < 5000) {
        windowValue += entry.value
      } else {
        windowValue = entry.value
        windowStart = at
      }
      windowLast = at
      cls = Math.max(cls, windowValue)
    }
  })
}

/** INP as the browsers define it: the worst interaction, or near it past fifty of them. */
function inp(): number | null {
  if (interactions.size === 0) return null
  const worstFirst = [...interactions.values()].sort((a, b) => b - a)
  return worstFirst[Math.min(worstFirst.length - 1, Math.floor(interactions.size / 50))] ?? null
}

let vitalsSent = false
let landedOn: string | null = null

function navigationType(): string | null {
  const [entry] = performance.getEntriesByType('navigation')
  return entry !== undefined && 'type' in entry && typeof entry.type === 'string'
    ? entry.type
    : null
}

function leaving(): void {
  try {
    if (!vitalsSent) {
      vitalsSent = true
      queue.push({
        kind: 'vitals',
        route: landedOn,
        lcp: lcp === null ? null : Math.round(lcp),
        inp: inp(),
        cls: Math.round(cls * 1000) / 1000,
        navigation: navigationType(),
      })
    }
    flush(true)
    flushCounted()
  } catch {
    /* Reporting must never become the error. */
  }
}

export function start(route: () => string | null, held: Caught[]): void {
  try {
    currentRoute = route
    landedOn = routeOf()
    for (const caught of held) report(caught)
    watchVitals()
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') leaving()
    })
    window.addEventListener('pagehide', leaving)
  } catch {
    /* Reporting must never become the error. */
  }
}
