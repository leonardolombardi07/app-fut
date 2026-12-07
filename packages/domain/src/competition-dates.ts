import { z } from 'zod'
import { type Competition } from './competition'
import { ClockTime, LocalDate, LocalDateTime, type Instant } from './ids'
import { type Match } from './match'
import { calendarDay } from './schedule'
import { addDays, instantOf, zoned } from './zoned-time'

/*
 * When a championship is played: a start and an end, each a day and a time
 * as the clock at its venue shows them (its time zone). Every game is planned
 * to kick off between them, both included (architecture.md section 11,
 * "Scheduling"); the screens offer no time outside them and the server
 * refuses a new one outside. A championship given days only runs from 00:00
 * of the first to 23:59 of the last (`wholeDayDates`).
 */

/** The longest a championship may run, in days. */
export const maxCompetitionDays = 731

const dayMs = 86_400_000

/** The clock of a start with no time given, and of an end with none. */
export const dayStart = ClockTime.parse('00:00')
export const dayEnd = ClockTime.parse('23:59')

/** Days from one calendar day to another: 0 for the same day. */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / dayMs)
}

/** A calendar day moved by some days. */
function shifted(day: LocalDate, days: number): LocalDate {
  return LocalDate.parse(addDays(day, days))
}

/** A day and a time of it as one value. */
export function localDateTime(day: LocalDate, time: ClockTime): LocalDateTime {
  return LocalDateTime.parse(`${day}T${time}`)
}

/** The calendar day of a local date-time. */
export function localDayOf(value: LocalDateTime): LocalDate {
  return LocalDate.parse(value.slice(0, 10))
}

/** The time of day of a local date-time. */
export function localClockOf(value: LocalDateTime): ClockTime {
  return ClockTime.parse(value.slice(11))
}

/** The instant (milliseconds) a time zone's clock shows a local date-time. */
export function localInstant(value: LocalDateTime, timeZone: string): number {
  const time = value.slice(11)
  return instantOf(
    value.slice(0, 10),
    Number(time.slice(0, 2)) * 60 + Number(time.slice(3)),
    timeZone,
  )
}

/** What a time zone's clock shows at an instant (milliseconds), to the minute. */
export function localDateTimeAt(at: number, timeZone: string): LocalDateTime {
  const { day, minutes } = zoned(at, timeZone)
  const hour = String(Math.floor(minutes / 60)).padStart(2, '0')
  return LocalDateTime.parse(`${day}T${hour}:${String(minutes % 60).padStart(2, '0')}`)
}

/** The start and the end: the end after the start, and not too far from it. */
export const CompetitionDates = z
  .object({ startsAt: LocalDateTime, endsAt: LocalDateTime })
  .refine((dates) => dates.startsAt < dates.endsAt, 'It ends after it starts')
  .refine(
    (dates) =>
      daysBetween(localDayOf(dates.startsAt), localDayOf(dates.endsAt)) < maxCompetitionDays,
    'A championship runs for two years at most',
  )
export type CompetitionDates = z.infer<typeof CompetitionDates>

type Dated = Pick<Competition, 'startsAt' | 'endsAt'>

/** The dates as one value, for compare-and-set. */
export function datesOf(competition: Dated): CompetitionDates {
  return { startsAt: competition.startsAt, endsAt: competition.endsAt }
}

export function sameDates(a: CompetitionDates, b: CompetitionDates): boolean {
  return a.startsAt === b.startsAt && a.endsAt === b.endsAt
}

/** Dates from a first and a last day alone, both whole: 00:00 of one to 23:59 of the other. */
export function wholeDayDates(first: LocalDate, last: LocalDate): CompetitionDates {
  return { startsAt: localDateTime(first, dayStart), endsAt: localDateTime(last, dayEnd) }
}

/** Whether the dates name no hour: they are shown as days alone. */
export function wholeDays(dates: CompetitionDates): boolean {
  return localClockOf(dates.startsAt) === dayStart && localClockOf(dates.endsAt) === dayEnd
}

/**
 * The days a game may be planned on, for a date input's `min` and `max`:
 * `<input type="date" min={allowed.min} max={allowed.max}>`. The hours of the
 * first and the last day are checked by `gameDateProblem`.
 */
export function allowedGameDays(competition: Dated): { min: LocalDate; max: LocalDate } {
  return { min: localDayOf(competition.startsAt), max: localDayOf(competition.endsAt) }
}

/** Why a game cannot be planned then: before the start or after the end. */
export type GameDayProblem = 'beforeStart' | 'afterEnd'

/** Why a calendar day cannot hold a game: no minute of it is between the start and the end. */
export function gameDayProblem(competition: Dated, day: string): GameDayProblem | undefined {
  if (day < localDayOf(competition.startsAt)) return 'beforeStart'
  if (day > localDayOf(competition.endsAt)) return 'afterEnd'
  return undefined
}

/** Why a game cannot kick off at a local date-time of the championship's clock. */
export function gameTimeProblem(competition: Dated, at: LocalDateTime): GameDayProblem | undefined {
  if (at < competition.startsAt) return 'beforeStart'
  if (at > competition.endsAt) return 'afterEnd'
  return undefined
}

/**
 * Why a game cannot kick off at an instant: the one rule, for screens and
 * server alike. The instant is read on the championship's clock, whatever
 * clock the person has. Only the kick-off is checked: how long a game really
 * takes is not known ahead.
 */
export function gameDateProblem(
  competition: Dated & Pick<Competition, 'timeZone'>,
  at: Instant | string,
): GameDayProblem | undefined {
  return gameTimeProblem(competition, localDateTimeAt(Date.parse(at), competition.timeZone))
}

/**
 * The planned games that would kick off outside other dates. A change of dates
 * takes their date away (`setCompetitionDates`'s `unschedule`), and is refused
 * while one of them is played or in progress.
 */
export function gamesOutside(
  competition: Pick<Competition, 'timeZone'>,
  dates: CompetitionDates,
  matches: readonly Match[],
): Match[] {
  return matches.filter(
    (match) =>
      match.status !== 'discarded' &&
      match.scheduledAt !== undefined &&
      gameDateProblem({ ...dates, timeZone: competition.timeZone }, match.scheduledAt) !==
        undefined,
  )
}

/**
 * Dates for a championship saved before it had any: from its first game or
 * today, whichever is earlier, to `extraDays` (two months by default) after
 * its last game or today, whichever is later. Whole days.
 */
export function derivedDates(
  matches: readonly Pick<Match, 'scheduledAt' | 'startedAt'>[],
  timeZone: string,
  today: LocalDate,
  extraDays = 60,
): CompetitionDates {
  const days = matches.flatMap((match) => {
    const at = match.scheduledAt ?? match.startedAt
    return at === undefined ? [] : [calendarDay(Date.parse(at), timeZone)]
  })
  days.sort()
  const first = days[0] === undefined ? today : LocalDate.parse(days[0])
  const lastPlayed = days.at(-1)
  const last = lastPlayed === undefined ? today : LocalDate.parse(lastPlayed)
  const startsOn = first < today ? first : today
  const latest = last > today ? last : today
  const endsOn = shifted(latest, extraDays)
  /* A very long history keeps its last two years. */
  return daysBetween(startsOn, endsOn) < maxCompetitionDays
    ? wholeDayDates(startsOn, endsOn)
    : wholeDayDates(shifted(endsOn, -(maxCompetitionDays - 1)), endsOn)
}

/**
 * Dates as long as others, from another day on: a new season keeps the length
 * and the hours of the one it follows.
 */
export function datesFrom(source: CompetitionDates, first: LocalDate): CompetitionDates {
  const days = daysBetween(localDayOf(source.startsAt), localDayOf(source.endsAt))
  return {
    startsAt: localDateTime(first, localClockOf(source.startsAt)),
    endsAt: localDateTime(shifted(first, days), localClockOf(source.endsAt)),
  }
}
