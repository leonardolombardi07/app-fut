import { Instant, defaultTimeZone, instantOf, zoned } from '@repo/domain'
import { useIntl } from 'react-intl'

/* The wall-clock values of date and time inputs, in the browser's timezone. */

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

/*
 * The same values on a group's clock (`groupTimeZone`), whatever the browser's
 * is: a group's peladas are set and read on the clock it plays by.
 */

/** An instant as a clock shows it, as input values: `YYYY-MM-DD`, `HH:mm` and the weekday (0 is Sunday). */
export function wallClockIn(
  instant: string | number,
  timeZone: string,
): { day: string; time: string; weekday: number } {
  const shown = zoned(typeof instant === 'number' ? instant : Date.parse(instant), timeZone)
  return {
    day: shown.day,
    time: `${pad(Math.floor(shown.minutes / 60))}:${pad(shown.minutes % 60)}`,
    weekday: shown.weekday,
  }
}

/** The instant a clock shows a day and a time, or `undefined` while either is incomplete. */
export function fromWallClock(day: string, time: string, timeZone: string): Instant | undefined {
  const minutes = minutesOf(time)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || minutes === undefined) return undefined
  const at = instantOf(day, minutes, timeZone)
  return Number.isNaN(at) ? undefined : Instant.parse(new Date(at).toISOString())
}

function minutesOf(time: string): number | undefined {
  const match = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(time)
  if (!match) return undefined
  const hours = Number(match[1])
  const minutes = Number(match[2])
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : undefined
}

/** The zone the device's own clock is on: the time its reader takes for their own. */
export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

/** The clock of the page it is called in: its group's (`PageClock`), else the app's default. */
export function useClockZone(): string {
  return useIntl().timeZone ?? defaultTimeZone
}

/**
 * The calendar day an instant falls on, on a clock, as a `Date` at the
 * browser's midnight of that day: for calendar arithmetic (`getDay`,
 * `getFullYear`, `localDay`), never as an instant.
 */
export function calendarDateIn(instant: string | number, timeZone: string): Date {
  const [year = 1970, month = 1, day = 1] = wallClockIn(instant, timeZone)
    .day.split('-')
    .map(Number)
  return new Date(year, month - 1, day)
}
