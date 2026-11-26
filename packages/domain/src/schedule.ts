import { type Availability, type Competition, type CompetitionSettings } from './competition'
import {
  type BlackoutId,
  type CourtId,
  Instant,
  type MatchId,
  type RefereeId,
  type TeamId,
} from './ids'
import { type Match } from './match'

/*
 * When and where a competition's games are played. Clashes are warned, never
 * refused: the organizer may know better. Auto-scheduling only proposes; it is
 * applied as plans like any other edit.
 */

/** A game on the schedule: when it starts and ends, in milliseconds. */
export type Slot = {
  match: Match
  start: number
  end: number
  courtId: CourtId | undefined
  refereeId: RefereeId | undefined
}

const minute = 60_000

function courtOf(match: Match): CourtId | undefined {
  return match.context.kind === 'competition' ? match.context.courtId : undefined
}

function refereeOf(match: Match): RefereeId | undefined {
  return match.context.kind === 'competition' ? match.context.refereeId : undefined
}

/** The wall-clock time of an instant in a time zone, "HH:mm". */
export function wallClock(at: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at)
  const hour = parts.find((part) => part.type === 'hour')?.value ?? '00'
  const minutes = parts.find((part) => part.type === 'minute')?.value ?? '00'
  return `${hour}:${minutes}`
}

/** The calendar day of an instant in a time zone, "YYYY-MM-DD". */
export function calendarDay(at: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(at)
  function part(type: Intl.DateTimeFormatPartTypes): string {
    return parts.find((each) => each.type === type)?.value ?? '00'
  }
  return `${part('year')}-${part('month')}-${part('day')}`
}

/** The games that have a time, in order. The others wait in a tray, never placed by guess. */
export function slotsOf(matches: readonly Match[], minutes: number): Slot[] {
  return matches
    .flatMap((match) => {
      if (match.status === 'discarded') return []
      const at = match.startedAt ?? match.scheduledAt
      if (at === undefined) return []
      const start = Date.parse(at)
      const end = match.endedAt === undefined ? start + minutes * minute : Date.parse(match.endedAt)
      return [
        {
          match,
          start,
          end: Math.max(end, start + minute),
          courtId: courtOf(match),
          refereeId: refereeOf(match),
        },
      ]
    })
    .sort((a, b) => a.start - b.start || a.match.id.localeCompare(b.match.id))
}

export type Clash =
  | { kind: 'team'; teamId: TeamId; with: MatchId }
  | { kind: 'court'; with: MatchId }
  | { kind: 'rest'; teamId: TeamId; with: MatchId; minutes: number }
  /** The court, or every court, is closed then. */
  | { kind: 'blackout'; blackoutId: BlackoutId }
  /** The team said it cannot play then. */
  | { kind: 'unavailable'; teamId: TeamId; absenceId: BlackoutId }
  /** Outside the team's earliest and latest kick-off. */
  | { kind: 'hours'; teamId: TeamId }
  | { kind: 'referee'; refereeId: RefereeId; with: MatchId }
  /** The referee belongs to one of the teams. */
  | { kind: 'refereeTeam'; refereeId: RefereeId; teamId: TeamId }

/** The rules a schedule is checked against. */
export type ScheduleRules = Pick<
  CompetitionSettings,
  'restMinutes' | 'availability' | 'referees' | 'timeZone'
>

/** What is wrong with a game at a time on a court, on its own: closed courts, team hours, referees. */
export function placeClashes(
  rules: ScheduleRules,
  place: {
    start: number
    end: number
    courtId: CourtId | null | undefined
    teams: readonly TeamId[]
    refereeId: RefereeId | null | undefined
  },
): Clash[] {
  const clashes: Clash[] = []
  const { availability } = rules
  for (const blackout of availability.blackouts) {
    const overlaps = Date.parse(blackout.from) < place.end && place.start < Date.parse(blackout.to)
    if (overlaps && (blackout.courtId === null || blackout.courtId === place.courtId)) {
      clashes.push({ kind: 'blackout', blackoutId: blackout.id })
    }
  }
  for (const absence of availability.absences) {
    if (!place.teams.includes(absence.teamId)) continue
    if (Date.parse(absence.from) < place.end && place.start < Date.parse(absence.to)) {
      clashes.push({ kind: 'unavailable', teamId: absence.teamId, absenceId: absence.id })
    }
  }
  const kickOff = wallClock(place.start, rules.timeZone)
  for (const hours of availability.hours) {
    if (!place.teams.includes(hours.teamId)) continue
    if (kickOff < hours.earliest || kickOff > hours.latest) {
      clashes.push({ kind: 'hours', teamId: hours.teamId })
    }
  }
  const referee = rules.referees.find((row) => row.id === place.refereeId)
  if (referee?.teamId && place.teams.includes(referee.teamId)) {
    clashes.push({ kind: 'refereeTeam', refereeId: referee.id, teamId: referee.teamId })
  }
  return clashes
}

function teamsOf(match: Match): TeamId[] {
  return [match.homeTeamId, match.awayTeamId]
}

/**
 * Why each game clashes: a team in two games at once, a court used twice, a
 * team with less rest than the competition asks, a closed court, a team that
 * cannot play then, or a referee in two places or refereeing their own team.
 */
export function clashesOf(
  slots: readonly Slot[],
  rules: ScheduleRules,
): ReadonlyMap<MatchId, readonly Clash[]> {
  const { restMinutes } = rules
  const clashes = new Map<MatchId, Clash[]>()
  function add(id: MatchId, clash: Clash): void {
    clashes.set(id, [...(clashes.get(id) ?? []), clash])
  }
  for (const slot of slots) {
    for (const clash of placeClashes(rules, { ...slot, teams: teamsOf(slot.match) })) {
      add(slot.match.id, clash)
    }
  }
  slots.forEach((a, index) => {
    for (const b of slots.slice(index + 1)) {
      const gap = b.start - a.end
      if (gap >= restMinutes * minute) break
      const shared = teamsOf(a.match).filter((id) => teamsOf(b.match).includes(id))
      for (const teamId of shared) {
        if (gap < 0) {
          add(a.match.id, { kind: 'team', teamId, with: b.match.id })
          add(b.match.id, { kind: 'team', teamId, with: a.match.id })
        } else {
          const minutes = Math.round(gap / minute)
          add(a.match.id, { kind: 'rest', teamId, with: b.match.id, minutes })
          add(b.match.id, { kind: 'rest', teamId, with: a.match.id, minutes })
        }
      }
      if (gap < 0 && a.courtId !== undefined && a.courtId === b.courtId) {
        add(a.match.id, { kind: 'court', with: b.match.id })
        add(b.match.id, { kind: 'court', with: a.match.id })
      }
      if (gap < 0 && a.refereeId !== undefined && a.refereeId === b.refereeId) {
        add(a.match.id, { kind: 'referee', refereeId: a.refereeId, with: b.match.id })
        add(b.match.id, { kind: 'referee', refereeId: a.refereeId, with: a.match.id })
      }
    }
  })
  return clashes
}

/** Where games can go: a day's window on some courts. */
export type Window = { day: string; from: string; to: string }

export type Placement = { matchId: MatchId; scheduledAt: Instant; courtId: CourtId | null }

/**
 * Put games into the free places of some windows, in order: the earliest
 * free court where neither team is playing, nor resting too little, the court
 * is open and both teams can play. What does not fit is left out, to be placed
 * by hand. A window's times are the venue's wall-clock times, turned into
 * instants by `toInstant`.
 */
export function autoSchedule(input: {
  competition: Pick<
    Competition,
    'matchMinutes' | 'restMinutes' | 'availability' | 'referees' | 'timeZone'
  >
  games: readonly Match[]
  /** Games already on the schedule, which the new ones work around. */
  taken: readonly Slot[]
  windows: readonly Window[]
  courts: readonly (CourtId | null)[]
  toInstant: (day: string, time: string) => Instant
}): Placement[] {
  const { matchMinutes, restMinutes } = input.competition
  const step = matchMinutes * minute
  const busy: { start: number; end: number; courtId: CourtId | null; teams: TeamId[] }[] =
    input.taken.map((slot) => ({
      start: slot.start,
      end: slot.end,
      courtId: slot.courtId ?? null,
      teams: teamsOf(slot.match),
    }))
  const free: { start: number; courtId: CourtId | null }[] = []
  for (const window of input.windows) {
    const from = Date.parse(input.toInstant(window.day, window.from))
    const to = Date.parse(input.toInstant(window.day, window.to))
    for (let start = from; start + step <= to; start += step) {
      for (const courtId of input.courts) free.push({ start, courtId })
    }
  }
  free.sort((a, b) => a.start - b.start)

  const placements: Placement[] = []
  for (const match of input.games) {
    const teams = teamsOf(match)
    const place = free.find((slot) => {
      const end = slot.start + step
      const own = placeClashes(input.competition, {
        start: slot.start,
        end,
        courtId: slot.courtId,
        teams,
        refereeId: null,
      })
      return (
        own.length === 0 &&
        busy.every(
          (other) =>
            !(
              (other.courtId !== null &&
                other.courtId === slot.courtId &&
                other.start < end &&
                slot.start < other.end) ||
              (other.teams.some((id) => teams.includes(id)) &&
                other.start < end + restMinutes * minute &&
                slot.start < other.end + restMinutes * minute)
            ),
        )
      )
    })
    if (!place) continue
    busy.push({ start: place.start, end: place.start + step, courtId: place.courtId, teams })
    placements.push({
      matchId: match.id,
      scheduledAt: Instant.parse(new Date(place.start).toISOString()),
      courtId: place.courtId,
    })
  }
  return placements
}

export type RefereePlacement = { matchId: MatchId; refereeId: RefereeId }

/**
 * A referee for each game that has a time and none yet: the least used one
 * who is free then and belongs to neither team. Games nobody can take are left
 * out. Only proposes, like auto-scheduling.
 */
export function assignReferees(input: {
  rules: ScheduleRules
  slots: readonly Slot[]
}): RefereePlacement[] {
  const { referees } = input.rules
  if (referees.length === 0) return []
  const load = new Map<RefereeId, number>(referees.map((referee) => [referee.id, 0]))
  const busy = new Map<RefereeId, { start: number; end: number }[]>()
  for (const slot of input.slots) {
    if (!slot.refereeId) continue
    load.set(slot.refereeId, (load.get(slot.refereeId) ?? 0) + 1)
    busy.set(slot.refereeId, [...(busy.get(slot.refereeId) ?? []), slot])
  }
  const placements: RefereePlacement[] = []
  for (const slot of input.slots) {
    if (slot.refereeId || slot.match.status !== 'scheduled') continue
    const teams = teamsOf(slot.match)
    const choice = [...referees]
      .filter(
        (referee) =>
          (referee.teamId === null || !teams.includes(referee.teamId)) &&
          (busy.get(referee.id) ?? []).every(
            (other) => other.end <= slot.start || slot.end <= other.start,
          ),
      )
      .sort(
        (a, b) => (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0) || a.name.localeCompare(b.name),
      )[0]
    if (!choice) continue
    load.set(choice.id, (load.get(choice.id) ?? 0) + 1)
    busy.set(choice.id, [...(busy.get(choice.id) ?? []), slot])
    placements.push({ matchId: slot.match.id, refereeId: choice.id })
  }
  return placements
}

/** Whether nothing limits when and where games are played. */
export function noAvailability(availability: Availability): boolean {
  return (
    availability.blackouts.length === 0 &&
    availability.absences.length === 0 &&
    availability.hours.length === 0
  )
}
