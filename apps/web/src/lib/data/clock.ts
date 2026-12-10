import { Instant, timeOrderedId, timeOrderedIdRandomBytes } from '@repo/domain'

/** The only place the app reads the clock for data. */
export function now(): Instant {
  return Instant.parse(new Date().toISOString())
}

/**
 * The current instant, read again on every render. A component reads the
 * clock through this, never `now()` or `Date.now()` in its body: React
 * Compiler takes a call with no inputs for a constant and would keep the
 * first instant for as long as the component stays on screen. Handlers,
 * effects and `useMemo` bodies call `now()`.
 */
export function useNow(): Instant {
  'use no memo'
  return now()
}

/** A new entity's id: time-ordered (architecture.md section 5). */
export function newId(): string {
  return timeOrderedId(Date.now(), [
    ...crypto.getRandomValues(new Uint8Array(timeOrderedIdRandomBytes)),
  ])
}

/** A command's id, which stays random: it names a try, not a row. */
export function newCommandId(): string {
  return crypto.randomUUID()
}
