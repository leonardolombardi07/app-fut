import { Instant } from '@repo/domain'

/** The current instant. The only place the app reads the clock for data. */
export function now(): Instant {
  return Instant.parse(new Date().toISOString())
}

/** A new unique id. Random for now; time-ordered (UUID v7) once the real API exists. */
export function newId(): string {
  return crypto.randomUUID()
}
