import { z } from 'zod'
import { type Competition } from './competition'
import { localDayOf, localInstant } from './competition-dates'
import {
  ClockTime,
  Instant,
  type CourtId,
  type LocalDateTime,
  type MatchId,
  type TeamId,
} from './ids'
import { type Match } from './match'
import { placeClashes, type Placement, type Slot } from './schedule'
import { openingOn, type OpeningHours } from './venue'
import { addDays, instantOf, weekdayOf, zoned } from './zoned-time'

/*
 * Assisted scheduling (C13.14, on date-times since C16.14): from the
 * championship's start and end, the courts in use and when they are open, how
 * long a game takes and the days and hours the organizer plays, a proposal of
 * when and where each game without a date is played. It only proposes: the
 * organizer reviews it, moves or drops games, and applies it as plans
 * (`planMatches`), as any other edit. Pure, so the screen recomputes it as the
 * inputs change. The rule is written out in architecture.md section 11.
 */

/** When games may be played: a weekday and a span of its clock, in the championship's time zone. */
export const PlayTime = z
  .object({ weekday: z.number().int().min(0).max(6), from: ClockTime, to: ClockTime })
  .refine((time) => time.from < time.to, 'A span ends after it starts')
export type PlayTime = z.infer<typeof PlayTime>

/** A court to play on and when its venue is open. No hours: not known, so nothing is ruled out. */
export type ScheduleCourt = {
  /** `null`: no court is named. */
  courtId: CourtId | null
  hours: OpeningHours
}

/** What a proposal is made from. */
export type ScheduleRequest = {
  competition: Pick<
    Competition,
    'stages' | 'restMinutes' | 'availability' | 'referees' | 'timeZone' | 'startsAt' | 'endsAt'
  >
  /** The games to place: those with no date yet. */
  games: readonly Match[]
  /** What is on the schedule already, and games the organizer placed by hand: worked around. */
  taken: readonly Slot[]
  /** The courts to use, in order of preference. */
  courts: readonly ScheduleCourt[]
  /** The daily windows: no game kicks off before one opens or ends after it closes. */
  times: readonly PlayTime[]
  /** No game kicks off before it; never before the championship's start. */
  from: LocalDateTime
  /** Every game ends by it; never after the championship's end, which it is when absent. */
  until?: LocalDateTime
  /** How long one game holds a court, breaks included. */
  minutes: number
  /** The most games one team plays on one day. */
  perTeamPerDay: number
}

/**
 * Why a game got no time. `noTime`: the days, the hours and the open courts
 * never meet between the start and the end, so there was no kick-off to give.
 * `order`: there are kick-offs, but all of them come before the last kick-off
 * of an earlier round, and a round never goes before the one it follows.
 * `full`: every kick-off on a free court went to another game. `teams`: free
 * courts are left, but at each of them one of its teams plays, rests, has
 * played its games for the day or said it cannot play.
 */
export type LeftReason = 'noTime' | 'order' | 'full' | 'teams'

export type Proposal = {
  /** In order of kick-off. */
  placements: Placement[]
  /** The games no free time took, in the order they were tried: they keep no date. */
  left: { match: Match; reason: LeftReason }[]
}

const minute = 60_000
const dayMinutes = 24 * 60

function minutesOf(time: ClockTime): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
}

function teamsOf(match: Match): TeamId[] {
  return [match.homeTeamId, match.awayTeamId]
}

/** A game's place in the order of play: its stage, then its round. */
function orderOf(stages: Competition['stages'], match: Match): [number, number] {
  if (match.context.kind !== 'competition') return [0, 0]
  const { stageId, round } = match.context
  const stage = stages.findIndex((row) => row.id === stageId)
  return [stage === -1 ? stages.length : stage, round]
}

/** A kick-off on a court, with its calendar day worked out once. */
type FreeSlot = { start: number; day: string; courtId: CourtId | null }

/** Earlier in the order of play: an earlier stage, or an earlier round of one. */
function before(a: [number, number], b: [number, number]): boolean {
  return a[0] < b[0] || (a[0] === b[0] && a[1] < b[1])
}

/**
 * When a court is open on a day, as minutes of that day's clock. Hours not
 * known: the whole day. Known: that weekday's span (which may run past
 * midnight) and what is left of the evening before; a weekday with no span is
 * closed.
 */
function openSpans(hours: OpeningHours, day: string): [number, number][] {
  if (hours.length === 0) return [[0, dayMinutes]]
  const spans: [number, number][] = []
  const eve = openingOn(hours, weekdayOf(addDays(day, -1)))
  if (eve !== undefined && eve.closes <= eve.opens) spans.push([0, minutesOf(eve.closes)])
  const today = openingOn(hours, weekdayOf(day))
  if (today !== undefined) {
    const opens = minutesOf(today.opens)
    const closes = minutesOf(today.closes)
    spans.push([opens, closes <= opens ? closes + dayMinutes : closes])
  }
  return spans
}

/**
 * The free kick-offs: every day from the first to the last, each window of
 * its weekday, each court while it is open. On a court they come one game
 * after the other from the latest of the window's opening, the court's and
 * the first moment allowed, for as long as a whole game still fits.
 */
function freeSlots(request: ScheduleRequest): FreeSlot[] {
  const { competition, times, courts, minutes } = request
  const { timeZone } = competition
  const step = minutes * minute
  const first = request.from > competition.startsAt ? request.from : competition.startsAt
  const last =
    request.until !== undefined && request.until < competition.endsAt
      ? request.until
      : competition.endsAt
  const firstMs = localInstant(first, timeZone)
  const lastMs = localInstant(last, timeZone)
  const lastDay = localDayOf(last)
  const slots: FreeSlot[] = []
  for (let day: string = localDayOf(first); day <= lastDay; day = addDays(day, 1)) {
    const weekday = weekdayOf(day)
    for (const time of times) {
      if (time.weekday !== weekday) continue
      const from = minutesOf(time.from)
      const to = minutesOf(time.to)
      for (const court of courts) {
        for (const [opens, closes] of openSpans(court.hours, day)) {
          const start = Math.max(instantOf(day, Math.max(from, opens), timeZone), firstMs)
          const end = Math.min(instantOf(day, Math.min(to, closes), timeZone), lastMs)
          for (let at = start; at + step <= end; at += step) {
            /* A window never crosses midnight, so every kick-off in it is on this day. */
            slots.push({ start: at, day, courtId: court.courtId })
          }
        }
      }
    }
  }
  /* Earliest first; at one time, the courts in the order given (the sort is stable). */
  return slots.sort((a, b) => a.start - b.start)
}

/**
 * Propose a time and a court for each game, earliest first and in the order
 * of play: a later round never kicks off before the last kick-off of an
 * earlier one. A kick-off is taken only if the court is free and open, the
 * whole game fits before the window closes and before the end, neither team
 * plays then nor rests less than the championship asks, neither has played
 * its games for that day, and both teams can play. What does not fit is left
 * out with the reason, to be placed by hand or with other inputs: nothing is
 * ever squeezed in or put past the end.
 */
export function proposeSchedule(request: ScheduleRequest): Proposal {
  const { competition, minutes, perTeamPerDay } = request
  const step = minutes * minute
  const rest = competition.restMinutes * minute
  const { timeZone } = competition
  const busy: { start: number; end: number; courtId: CourtId | null; teams: TeamId[] }[] =
    request.taken.map((slot) => ({
      start: slot.start,
      end: slot.end,
      courtId: slot.courtId ?? null,
      teams: teamsOf(slot.match),
    }))
  /* Games per team per day, as "team|day". */
  const perDay = new Map<string, number>()
  function countOn(teams: readonly TeamId[], day: string): void {
    for (const team of teams) perDay.set(`${team}|${day}`, (perDay.get(`${team}|${day}`) ?? 0) + 1)
  }
  /* The games already on the schedule: their kick-offs, and where they stand in the order of play. */
  const takenStarts = request.taken.map((slot) => {
    countOn(teamsOf(slot.match), zoned(slot.start, timeZone).day)
    return { start: slot.start, order: orderOf(competition.stages, slot.match) }
  })

  const free = freeSlots(request)
  const offered = free.length
  const games = [...request.games].sort((a, b) => {
    const [stageA, roundA] = orderOf(competition.stages, a)
    const [stageB, roundB] = orderOf(competition.stages, b)
    return stageA - stageB || roundA - roundB || a.id.localeCompare(b.id)
  })

  function courtFree(slot: FreeSlot): boolean {
    const end = slot.start + step
    return !busy.some(
      (other) => other.courtId === slot.courtId && other.start < end && slot.start < other.end,
    )
  }

  const placements: Placement[] = []
  const left: Proposal['left'] = []
  /*
   * The order of play: a round kicks off no earlier than the last kick-off of
   * the rounds before it, those placed here and those already on the schedule.
   */
  let group = ''
  let latest = 0
  let floor = 0
  for (const match of games) {
    const order = orderOf(competition.stages, match)
    const key = order.join(':')
    if (key !== group) {
      group = key
      floor = takenStarts.reduce(
        (last, row) => (row.start > last && before(row.order, order) ? row.start : last),
        latest,
      )
    }
    const teams = teamsOf(match)
    const index = free.findIndex((slot) => {
      const { day } = slot
      if (slot.start < floor) return false
      if (teams.some((team) => (perDay.get(`${team}|${day}`) ?? 0) >= perTeamPerDay)) return false
      const end = slot.start + step
      if (!courtFree(slot)) return false
      const resting = busy.some(
        (other) =>
          other.teams.some((team) => teams.includes(team)) &&
          other.start < end + rest &&
          slot.start < other.end + rest,
      )
      if (resting) return false
      return (
        placeClashes(competition, {
          start: slot.start,
          end,
          courtId: slot.courtId,
          teams,
          refereeId: null,
        }).length === 0
      )
    })
    const slot = free[index]
    if (slot === undefined) {
      const reason: LeftReason =
        offered === 0
          ? 'noTime'
          : free.length > 0 && free.every((other) => other.start < floor)
            ? 'order'
            : free.some((other) => other.start >= floor && courtFree(other))
              ? 'teams'
              : 'full'
      left.push({ match, reason })
      continue
    }
    free.splice(index, 1)
    busy.push({ start: slot.start, end: slot.start + step, courtId: slot.courtId, teams })
    countOn(teams, slot.day)
    if (slot.start > latest) latest = slot.start
    placements.push({
      matchId: match.id,
      scheduledAt: Instant.parse(new Date(slot.start).toISOString()),
      courtId: slot.courtId,
    })
  }
  placements.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
  return { placements, left }
}

/**
 * The games as they would be with some placements applied: what the screen
 * checks for clashes before applying a proposal the organizer adjusted.
 */
export function withPlacements(
  matches: readonly Match[],
  placements: readonly Placement[],
): Match[] {
  const byId = new Map<MatchId, Placement>(placements.map((row) => [row.matchId, row]))
  return matches.map((match) => {
    const placement = byId.get(match.id)
    if (placement === undefined || match.context.kind !== 'competition') return match
    const context = { ...match.context }
    if (placement.courtId === null) delete context.courtId
    else context.courtId = placement.courtId
    return { ...match, scheduledAt: placement.scheduledAt, context }
  })
}
