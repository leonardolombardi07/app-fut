/*
 * How fast the upload queue (`upload-queue.ts`) may start the requests the
 * API counts (docs/backend.md, "Rate limits"). The API states its limit only
 * when a request is over it: a 429 with `Retry-After`, the seconds until its
 * window ends. Nothing here knows a budget or a window's length; both are
 * learned from those answers:
 *
 * - A 429 closes the gate for its kind until the window ends: no request of
 *   that kind starts meanwhile, so the rest wait instead of failing.
 * - Two 429s give two window ends, and the span between them is the window.
 *   Once every answer of a window that met a 429 is in, the requests it
 *   accepted are the budget.
 * - With both known, the gate closes after the budget's worth of starts until
 *   the window ends, so a request is not sent only to be refused: through the
 *   API's `PUT`, a refused upload has already sent its bytes.
 *
 * A 429 always wins over what was learned: another tab or device of the same
 * account spends the same budget. A learned budget that turns out too low
 * only slows the queue; it never fails an upload.
 */

/** What the API counts apart, as far as an upload goes: the ticket or the `PUT`, and the confirmation or a command. */
export type PaceKind = 'uploads' | 'commands'

/** Past a window's end before starting again: `Retry-After` is whole seconds, rounded on the server. */
const marginMs = 750

/** The window a request was started in: its starts, what is still out, and what was accepted. */
type Window = { started: number; out: number; accepted: number; limited: boolean }

type Gate = {
  /** No request of this kind starts before this time. */
  closedUntil: number
  /** The window now, once one began at a known end of another; else undefined. */
  current: Window | undefined
  /** When the current window began: the last window end a 429 told of, or one learned after it. */
  windowStart: number | undefined
  /** Learned from two window ends. */
  windowMs: number | undefined
  /** Learned from a whole window that met a 429. */
  budget: number | undefined
}

const gates: Record<PaceKind, Gate> = {
  uploads: emptyGate(),
  commands: emptyGate(),
}

function emptyGate(): Gate {
  return {
    closedUntil: 0,
    current: undefined,
    windowStart: undefined,
    windowMs: undefined,
    budget: undefined,
  }
}

const listeners = new Set<() => void>()

/** Hears a gate closing or opening, to show how long the queue waits. */
export function onPaceChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function changed(): void {
  for (const listener of listeners) listener()
}

/** Until when a kind's gate is closed, if it is now. */
export function closedUntil(kind: PaceKind, now: number): number | undefined {
  const until = gates[kind].closedUntil
  return until > now ? until : undefined
}

/** Moves to the window `now` is in, where the windows' length is known. */
function roll(gate: Gate, now: number): void {
  const { windowStart, windowMs } = gate
  if (windowStart === undefined || windowMs === undefined || now < windowStart + windowMs) return
  const passed = Math.floor((now - windowStart) / windowMs)
  gate.windowStart = windowStart + passed * windowMs
  gate.current = { started: 0, out: 0, accepted: 0, limited: false }
}

/** Learns the budget from a window that met a 429, once all its answers are in. */
function learn(gate: Gate, window: Window): void {
  if (!window.limited || window.out > 0) return
  if (window.accepted > 0) gate.budget = window.accepted
}

/** A sleeper woken early when the tab shows again: timers in a hidden tab run late. */
const sleepers = new Set<() => void>()

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    for (const wake of [...sleepers]) wake()
  })
}

/** Why a wait stopped: what aborted it, as an error. */
export function abortReason(signal: AbortSignal): Error {
  return signal.reason instanceof Error
    ? signal.reason
    : new DOMException('Cancelled', 'AbortError')
}

/** Waits until `deadline` by the clock, or until woken; rejects when `signal` aborts. */
export function sleepUntil(deadline: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(abortReason(signal))
      return
    }
    const timer = setTimeout(done, Math.max(0, deadline - Date.now()))
    function done() {
      clearTimeout(timer)
      sleepers.delete(done)
      signal.removeEventListener('abort', aborted)
      resolve()
    }
    function aborted() {
      clearTimeout(timer)
      sleepers.delete(done)
      reject(abortReason(signal))
    }
    sleepers.add(done)
    signal.addEventListener('abort', aborted, { once: true })
  })
}

/** A start the gate let through: say how its request ended with exactly one of these. */
export type Ticket = {
  /** Answered, and counted by the API. */
  counted: () => void
  /** Answered without being counted (the API had no file store to sign for). */
  uncounted: () => void
  /** Refused as over the limit: the gate closes for `seconds`. */
  limited: (seconds: number | undefined) => void
}

/**
 * Waits until a request of `kind` may start, then holds its place in the
 * window. Rejects only when `signal` aborts.
 */
export async function admit(kind: PaceKind, signal: AbortSignal): Promise<Ticket> {
  const gate = gates[kind]
  for (;;) {
    const now = Date.now()
    if (now < gate.closedUntil) {
      await sleepUntil(gate.closedUntil, signal)
      continue
    }
    roll(gate, now)
    const { current, windowStart, windowMs, budget } = gate
    if (
      current !== undefined &&
      windowStart !== undefined &&
      windowMs !== undefined &&
      budget !== undefined &&
      current.started >= budget
    ) {
      gate.closedUntil = windowStart + windowMs + marginMs
      changed()
      continue
    }
    return start(gate, current)
  }
}

function start(gate: Gate, window: Window | undefined): Ticket {
  if (window !== undefined) {
    window.started += 1
    window.out += 1
  }
  let settled = false
  function settle(): boolean {
    if (settled) return false
    settled = true
    if (window !== undefined) window.out -= 1
    return true
  }
  return {
    counted() {
      if (!settle() || window === undefined) return
      window.accepted += 1
      learn(gate, window)
    },
    uncounted() {
      if (!settle() || window === undefined) return
      window.started -= 1
      learn(gate, window)
    },
    limited(seconds) {
      if (!settle()) return
      if (window !== undefined) {
        window.limited = true
        learn(gate, window)
      }
      closeAfterLimited(gate, seconds)
    },
  }
}

/**
 * Without `Retry-After` the window's end is unknown: a minute, as the change
 * feed assumes (`signals.ts`), and nothing is learned from it.
 */
const unknownWaitMs = 60_000

function closeAfterLimited(gate: Gate, seconds: number | undefined): void {
  const now = Date.now()
  if (seconds === undefined) {
    gate.closedUntil = Math.max(gate.closedUntil, now + unknownWaitMs)
    changed()
    return
  }
  const end = now + seconds * 1000
  /* Several requests out at once meet the same end; only a later one is news. */
  if (gate.windowStart !== undefined && end <= gate.windowStart + marginMs * 2) {
    gate.closedUntil = Math.max(gate.closedUntil, end + marginMs)
    changed()
    return
  }
  if (gate.windowStart !== undefined) {
    /* Whole seconds: the ends are known to a second at best. A span over several windows is a multiple, so the least wins. */
    const span = Math.round((end - gate.windowStart) / 1000) * 1000
    if (span > 0) gate.windowMs = gate.windowMs === undefined ? span : Math.min(gate.windowMs, span)
  }
  gate.windowStart = end
  gate.current = { started: 0, out: 0, accepted: 0, limited: false }
  gate.closedUntil = Math.max(gate.closedUntil, end + marginMs)
  changed()
}
