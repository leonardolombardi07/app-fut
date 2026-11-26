import { Instant } from '@repo/domain'

/*
 * The wall-clock values of date and time inputs, in the browser's timezone.
 * Until venues carry a timezone, the organizer's browser is the venue's clock.
 */

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

/** `YYYY-MM-DDTHH:mm`, the value format of datetime-local. */
export function toLocalInput(date: Date): string {
  return `${localDay(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** `YYYY-MM-DD`, the value format of a date input. */
export function localDay(date: Date): string {
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** `HH:mm`, the value format of a time input. */
export function localTime(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** An instant from a local day and time, or `undefined` while either is incomplete. */
export function fromLocal(day: string, time: string): Instant | undefined {
  const date = new Date(`${day}T${time}`)
  return Number.isNaN(date.getTime()) ? undefined : Instant.parse(date.toISOString())
}
