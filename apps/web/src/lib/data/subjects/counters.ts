import { countWith } from '@/lib/telemetry'
import type { Device } from './device'

/*
 * What the subject store did on this page, counted and sent once when the
 * page goes (data-loading.md section 17, piece 8): enough to see in
 * production whether devices keep up, never what anyone wrote or read.
 * Counts and fixed reasons only, one report per page, in a batch of its own
 * (`@/lib/telemetry`): an API that does not know the kind refuses the batch
 * it comes in, and the page's errors must not go down with it.
 */

/** The API's bound on any count. */
const countAtMost = 100_000

function more(count: number): number {
  return Math.min(countAtMost, count + 1)
}

/** Why a subject was read whole when the device held it. */
export type RereadReason = 'epoch' | 'behind' | 'access'

/** A refusal's code, as the API names it: anything else is counted as `other`. */
const refusalCode = /^[a-z][A-Za-z]{0,30}$/
/** At most this many codes, the rest counted as `other`. */
const codesAtMost = 8

type Tally = {
  rereads: Record<RereadReason, number>
  refused: Map<string, number>
  signals: { count: number; totalMs: number; maxMs: number }
  prefetch: { asked: number; kept: number; skipped: number; used: number }
  /** Times the vendor's socket was found deaf (`live.ts`, section 17). */
  deaf: number
}

function fresh(): Tally {
  return {
    rereads: { epoch: 0, behind: 0, access: 0 },
    refused: new Map(),
    signals: { count: 0, totalMs: 0, maxMs: 0 },
    prefetch: { asked: 0, kept: 0, skipped: 0, used: 0 },
    deaf: 0,
  }
}

let tally = fresh()
let counting = false

type Mode = 'starting' | 'local' | 'leader' | 'follower'
/** Where the store and the outbox say what they run on and hold; unset until they start. */
type Sources = {
  device?: () => Device | undefined
  mode?: () => Mode
  pending?: () => Pending
}
const sources: Sources = {}

/**
 * From when the store opens: a page that never opened it has nothing to say.
 * The store says which device and mode it runs in.
 */
export function startCounting(device: () => Device | undefined, mode: () => Mode): void {
  sources.device = device
  sources.mode = mode
  if (counting) return
  counting = true
  countWith(takeReport)
}

/** The outbox says what it holds unsent. */
export function countPendingWith(pending: () => Pending): void {
  sources.pending = pending
}

export function countReread(reason: RereadReason): void {
  if (counting) tally.rereads[reason] = more(tally.rereads[reason])
}

/** A command the API refused when the outbox sent it, by its code. */
export function countRefused(code: string): void {
  if (!counting) return
  const known =
    refusalCode.test(code) && (tally.refused.has(code) || tally.refused.size < codesAtMost)
  const as = known ? code : 'other'
  tally.refused.set(as, more(tally.refused.get(as) ?? 0))
}

/** The vendor's socket subscribed but did not tell what the poll found. */
export function countDeaf(): void {
  if (counting) tally.deaf = more(tally.deaf)
}

export function countPrefetch(what: 'asked' | 'kept' | 'skipped' | 'used'): void {
  if (counting) tally.prefetch[what] = more(tally.prefetch[what])
}

/** When this page's own writes were answered, by `subject@version`, until their signal comes. */
const answeredAt = new Map<string, number>()
/** Writes still awaited past this many are let go, oldest first. */
const awaitedAtMost = 200

/** This page's command was answered with this subject at this version. */
export function countWrote(subject: string, version: number): void {
  if (!counting) return
  answeredAt.set(`${subject}@${String(version)}`, performance.now())
  for (const oldest of answeredAt.keys()) {
    if (answeredAt.size <= awaitedAtMost) break
    answeredAt.delete(oldest)
  }
}

/**
 * The signal of this page's own write came back (and is dropped): how long
 * after the answer. A signal may beat the answer to the page: that counts as 0.
 */
export function countOwnSignal(subject: string, version: number): void {
  const key = `${subject}@${String(version)}`
  const at = answeredAt.get(key)
  if (at === undefined) return
  answeredAt.delete(key)
  /* Within what the API takes: a page left open for days still reports. */
  const ms = Math.min(600_000, Math.max(0, Math.round(performance.now() - at)))
  tally.signals.count = Math.min(countAtMost, tally.signals.count + 1)
  tally.signals.totalMs = Math.min(1e9, tally.signals.totalMs + ms)
  tally.signals.maxMs = Math.max(tally.signals.maxMs, ms)
}

/** What the outbox holds as the page goes. */
export type Pending = { count: number; oldestMadeAt: number | undefined }

export type DataReport = {
  kind: 'data'
  device: 'disk' | 'memory'
  /** Why the rows lived in memory: nobody signed in, or the browser gave no storage. */
  memory: 'signedOut' | 'unavailable' | null
  mode: Mode
  pending: number
  /** How long the oldest unsent command has waited, ms. */
  oldestPendingMs: number | null
  rereads: Record<RereadReason, number>
  refused: Record<string, number>
  signals: { count: number; totalMs: number; maxMs: number }
  prefetch: { asked: number; kept: number; skipped: number; used: number }
  deaf: number
}

/**
 * The page's report, from what the store says now, or nothing when it never
 * opened; counting starts over after it (a page hidden and shown again sends
 * what happened since).
 */
export function takeReport(): DataReport | undefined {
  const device = sources.device?.()
  if (!counting || device === undefined) return undefined
  const pending = sources.pending?.() ?? { count: 0, oldestMadeAt: undefined }
  const report: DataReport = {
    kind: 'data',
    device: device.kind === 'memory' ? 'memory' : 'disk',
    memory:
      device.kind !== 'memory' ? null : device.why === signedOutWhy ? 'signedOut' : 'unavailable',
    mode: sources.mode?.() ?? 'starting',
    pending: Math.min(countAtMost, pending.count),
    oldestPendingMs:
      pending.oldestMadeAt === undefined
        ? null
        : Math.min(600_000, Math.max(0, Math.round(Date.now() - pending.oldestMadeAt))),
    rereads: { ...tally.rereads },
    refused: Object.fromEntries(tally.refused),
    signals: { ...tally.signals },
    prefetch: { ...tally.prefetch },
    deaf: tally.deaf,
  }
  tally = fresh()
  return report
}

/** For the proof screen: what would be sent now, without starting over. */
export function peekTally(): Omit<Tally, 'refused'> & { refused: Record<string, number> } {
  return { ...tally, refused: Object.fromEntries(tally.refused) }
}

/** The `why` of a device kept in memory because nobody is signed in (`store.ts`). */
export const signedOutWhy = 'Nobody is signed in'
