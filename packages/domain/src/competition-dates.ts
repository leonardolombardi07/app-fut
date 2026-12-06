import { z } from 'zod'
import { type Competition } from './competition'
import { LocalDate, type Instant } from './ids'
import { type Match } from './match'
import { calendarDay } from './schedule'
import { addDays } from './zoned-time'

/*
 * When a championship is played: a first and a last day, both included, in
 * its time zone. Every game's planned date falls between them (architecture.md
 * section 11, "Scheduling"); the screens offer no day outside them and the
 * server refuses one.
 */

/** The longest a championship may run, in days. */
export const maxCompetitionDays = 731

const dayMs = 86_400_000

/** Days from one calendar day to another: 0 for the same day. */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / dayMs)
}

/** A calendar day moved by some days. */
function shifted(day: LocalDate, days: number): LocalDate {
  return LocalDate.parse(addDays(day, days))
}

/** The first and last day, in order and not too far apart. */
export const CompetitionDates = z
  .object({ startsOn: LocalDate, endsOn: LocalDate })
  .refine((dates) => dates.startsOn <= dates.endsOn, 'It ends on or after the day it starts')
  .refine(
    (dates) => daysBetween(dates.startsOn, dates.endsOn) < maxCompetitionDays,
    'A championship runs for two years at most',
  )
export type CompetitionDates = z.infer<typeof CompetitionDates>

/** The dates as one value, for compare-and-set. */
export function datesOf(competition: Pick<Competition, 'startsOn' | 'endsOn'>): CompetitionDates {
  return { startsOn: competition.startsOn, endsOn: competition.endsOn }
}

export function sameDates(a: CompetitionDates, b: CompetitionDates): boolean {
  return a.startsOn === b.startsOn && a.endsOn === b.endsOn
}

/**
 * The days a game may be planned on, for a date input's `min` and `max`:
 * `<input type="date" min={allowed.min} max={allowed.max}>`.
 */
export function allowedGameDays(competition: Pick<Competition, 'startsOn' | 'endsOn'>): {
  min: LocalDate
  max: LocalDate
} {
  return { min: competition.startsOn, max: competition.endsOn }
}

/** Why a calendar day cannot hold a game: before the first day or after the last. */
export type GameDayProblem = 'beforeStart' | 'afterEnd'

export function gameDayProblem(
  competition: Pick<Competition, 'startsOn' | 'endsOn'>,
  day: string,
): GameDayProblem | undefined {
  if (day < competition.startsOn) return 'beforeStart'
  if (day > competition.endsOn) return 'afterEnd'
  return undefined
}

/** Why a game cannot start at an instant: its day, in the championship's time zone. */
export function gameDateProblem(
  competition: Pick<Competition, 'startsOn' | 'endsOn' | 'timeZone'>,
  at: Instant | string,
): GameDayProblem | undefined {
  return gameDayProblem(competition, calendarDay(Date.parse(at), competition.timeZone))
}

/** The planned games that would fall outside other dates: a change of dates waits for them. */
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
 * Dates for a championship saved before it had any: from its first planned
 * game (or today) to its last, with room after it for what is still to be
 * scheduled (`extraDays`, two months by default).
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
    ? { startsOn, endsOn }
    : { startsOn: shifted(endsOn, -(maxCompetitionDays - 1)), endsOn }
}
