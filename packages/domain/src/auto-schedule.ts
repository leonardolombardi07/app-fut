import { z } from 'zod'
import { type Competition } from './competition'
import { ClockTime, Instant, type CourtId, type LocalDate, type MatchId, type TeamId } from './ids'
import { type Match } from './match'
import { calendarDay, placeClashes, type Placement, type Slot } from './schedule'
import { addDays, instantOf, weekdayOf } from './zoned-time'

/*
 * Assisted scheduling (C13.14): from the championship's dates, the courts in
 * use, how long a game takes and the days and hours the organizer plays, a
 * proposal of when and where each game without a date is played. It only
 * proposes: the organizer reviews it, moves or drops games, and applies it as
 * plans (`planMatches`), as any other edit. Pure, so the screen recomputes it
 * as the inputs change.
 */

/** When games may be played: a weekday and a span of its clock, in the championship's time zone. */
export const PlayTime = z
  .object({ weekday: z.number().int().min(0).max(6), from: ClockTime, to: ClockTime })
  .refine((time) => time.from < time.to, 'A span ends after it starts')
export type PlayTime = z.infer<typeof PlayTime>

/** What a proposal is made from. */
export type ScheduleRequest = {
  competition: Pick<
    Competition,
    'stages' | 'restMinutes' | 'availability' | 'referees' | 'timeZone' | 'startsOn' | 'endsOn'
  >
  /** The games to place: those with no date yet. */
  games: readonly Match[]
  /** What is on the schedule already, and games the organizer placed by hand: worked around. */
  taken: readonly Slot[]
  /** The courts to use, in order of preference. `null`: no court is named. */
  courts: readonly (CourtId | null)[]
  times: readonly PlayTime[]
  /** The first day to use; never before the championship's first day. */
  from: LocalDate
  /** How long one game holds a court, breaks included. */
  minutes: number
  /** The most games one team plays on one day. */
  perTeamPerDay: number
}

export type Proposal = {
  /** In order of kick-off. */
  placements: Placement[]
  /** The games no free time took, in the order they were tried. */
  left: Match[]
}

const minute = 60_000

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

/** The free kick-offs: every day of the period, each span of its weekday, each court. */
function freeSlots(request: ScheduleRequest): FreeSlot[] {
  const { competition, times, courts, minutes } = request
  const step = minutes * minute
  const first = request.from > competition.startsOn ? request.from : competition.startsOn
  const slots: FreeSlot[] = []
  for (let day: string = first; day <= competition.endsOn; day = addDays(day, 1)) {
    const weekday = weekdayOf(day)
    for (const time of times) {
      if (time.weekday !== weekday) continue
      const from = instantOf(day, minutesOf(time.from), competition.timeZone)
      const to = instantOf(day, minutesOf(time.to), competition.timeZone)
      for (let start = from; start + step <= to; start += step) {
        for (const courtId of courts) slots.push({ start, day, courtId })
      }
    }
  }
  /* Earliest first; at one time, the courts in the order given. */
  return slots.sort((a, b) => a.start - b.start)
}

/**
 * Propose a time and a court for each game, earliest first and in the order
 * of play: a later round never goes to a day before an earlier one. A slot is
 * taken only if the court is free, neither team plays then nor rests less
 * than the championship asks, neither has played its games for that day, the
 * court is open and both teams can play. What does not fit is left out, to be
 * placed by hand or with other inputs.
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
  /* The games already on the schedule: their days, and where they stand in the order of play. */
  const takenDays = request.taken.map((slot) => {
    const day = calendarDay(slot.start, timeZone)
    countOn(teamsOf(slot.match), day)
    return { day, order: orderOf(competition.stages, slot.match) }
  })

  const free = freeSlots(request)
  const games = [...request.games].sort((a, b) => {
    const [stageA, roundA] = orderOf(competition.stages, a)
    const [stageB, roundB] = orderOf(competition.stages, b)
    return stageA - stageB || roundA - roundB || a.id.localeCompare(b.id)
  })

  const placements: Placement[] = []
  const left: Match[] = []
  /*
   * The order of play: a round starts no earlier than the last day of the
   * rounds before it, those placed here and those already on the schedule.
   */
  let group = ''
  let latestDay = ''
  let floor = ''
  for (const match of games) {
    const order = orderOf(competition.stages, match)
    const key = order.join(':')
    if (key !== group) {
      group = key
      floor = takenDays.reduce(
        (last, row) => (row.day > last && before(row.order, order) ? row.day : last),
        latestDay,
      )
    }
    const teams = teamsOf(match)
    const index = free.findIndex((slot) => {
      const { day } = slot
      if (day < floor) return false
      if (teams.some((team) => (perDay.get(`${team}|${day}`) ?? 0) >= perTeamPerDay)) return false
      const end = slot.start + step
      const blocked = busy.some(
        (other) =>
          (other.courtId === slot.courtId && other.start < end && slot.start < other.end) ||
          (other.teams.some((team) => teams.includes(team)) &&
            other.start < end + rest &&
            slot.start < other.end + rest),
      )
      if (blocked) return false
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
      left.push(match)
      continue
    }
    free.splice(index, 1)
    const { day } = slot
    busy.push({ start: slot.start, end: slot.start + step, courtId: slot.courtId, teams })
    countOn(teams, day)
    if (day > latestDay) latestDay = day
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
