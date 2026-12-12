/*
 * Wall-clock time in a time zone, both ways. A venue's agenda is laid out in
 * the venue's own clock, whatever clock the person looking at it has.
 */

const dayMs = 24 * 60 * 60 * 1000

/** An instant as a place's clock shows it. */
export type Zoned = {
  /** "YYYY-MM-DD" */
  day: string
  /** 0 is Sunday. */
  weekday: number
  /** Minutes since that day's midnight. */
  minutes: number
}

/** The zone a place or group keeps its clock in when it has not said: Brazil's. */
export const defaultTimeZone = 'America/Sao_Paulo'

/** Whether a name is a time zone this runtime knows (an IANA name such as "America/Manaus"). */
export function isKnownTimeZone(name: string): boolean {
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: name })
    return true
  } catch {
    return false
  }
}

const formats = new Map<string, Intl.DateTimeFormat>()

function formatOf(timeZone: string): Intl.DateTimeFormat {
  const known = formats.get(timeZone)
  if (known) return known
  const format = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  formats.set(timeZone, format)
  return format
}

/** The day a calendar date falls on, 0 being Sunday. */
export function weekdayOf(day: string): number {
  return new Date(`${day}T00:00:00.000Z`).getUTCDay()
}

/** A calendar date some days later, or earlier. */
export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) + days * dayMs).toISOString().slice(0, 10)
}

/** What a time zone's clock shows at an instant (milliseconds). */
export function zoned(at: number, timeZone: string): Zoned {
  const parts = formatOf(timeZone).formatToParts(at)
  function part(type: Intl.DateTimeFormatPartTypes): string {
    return parts.find((each) => each.type === type)?.value ?? '00'
  }
  const day = `${part('year')}-${part('month')}-${part('day')}`
  return {
    day,
    weekday: weekdayOf(day),
    minutes: Number(part('hour')) * 60 + Number(part('minute')),
  }
}

/**
 * The instant (milliseconds) that shows on `to`'s clock the day and time `at`
 * shows on `from`'s: a day typed on one clock, kept as typed on another.
 */
export function sameWallClock(at: number, from: string, to: string): number {
  const { day, minutes } = zoned(at, from)
  return instantOf(day, minutes, to)
}

/**
 * The instant (milliseconds) a time zone's clock shows a day and a minute of
 * it. Minutes may pass 1440: "25:00" is one in the morning of the next day.
 * A time a clock change skips lands on the hour after it.
 */
export function instantOf(day: string, minutes: number, timeZone: string): number {
  const wall = Date.parse(`${day}T00:00:00.000Z`) + minutes * 60_000
  let guess = wall
  /* Twice: the offset at the first guess may differ from the one at the answer. */
  for (let pass = 0; pass < 2; pass += 1) {
    const shown = zoned(guess, timeZone)
    const shownWall = Date.parse(`${shown.day}T00:00:00.000Z`) + shown.minutes * 60_000
    guess += wall - shownWall
  }
  return guess
}
