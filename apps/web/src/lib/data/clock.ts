import { Instant } from '@repo/domain'

/** The current instant. The only place the app reads the clock for data. */
export function now(): Instant {
  return Instant.parse(new Date().toISOString())
}

/**
 * The current instant, read again on every render. A component reads the
 * clock through this, never `now()` or `Date.now()` in its body: React
 * Compiler takes a call with no inputs for a constant and would keep the
 * first instant for as long as the component stays on screen. Handlers,
 * effects and `useMemo` bodies call `now()` as before.
 */
export function useNow(): Instant {
  'use no memo'
  return now()
}

/** A new unique id. Random for now; time-ordered (UUID v7) once the real API exists. */
export function newId(): string {
  return crypto.randomUUID()
}
