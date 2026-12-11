import { type Poll } from './community'
import {
  occasionKey,
  type OccasionKey,
  type PlayerStats,
  type StatsCompetition,
} from './group-stats'
import {
  AttendanceId,
  Instant,
  MatchEventId,
  PollId,
  TallyId,
  type MatchId,
  type PlayerId,
  type SessionId,
} from './ids'
import { type Lineup } from './lineup'
import { cardColours, type Match, type MatchEvent, type MatchSide, type Side } from './match'
import { Centavos } from './money'
import { playerHistory, type PlayerHistoryDay } from './player-history'
import { type QueryResult, type ServedMatch } from './queries'
import { type Attendance, type Session, type SessionTally } from './session'

/*
 * A career in the groups a person is not in now (`careerOutside`), turned
 * back into rows of their own, so the same projection (`groupStats`,
 * `playerHistory`) counts them as it counts a current group's: the numbers,
 * the period chips and the list of games cannot disagree with how a group
 * counts them.
 *
 * The rows hold the asker alone. A match keeps its score through goals with
 * nobody credited; a lineup names only them; a day's total names only their
 * goals; a poll they won has their own ballot. Read through `groupStats`,
 * only the asker's own row is true: whatever it says of the day (how many
 * were there, who scored) is of these rows, not of the day.
 */

export type CareerOutside = QueryResult<'careerOutside'>

export type CareerOutsideInput = {
  sessions: Session[]
  competitions: StatsCompetition[]
  matches: Match[]
  eventsByMatch: Map<MatchId, MatchEvent[]>
  tallies: Map<SessionId, SessionTally>
  attendances: Attendance[]
  polls: Poll[]
}

/** When the lines of a game with no time at all say they were logged: nothing reads it. */
const undated = Instant.parse('1970-01-01T00:00:00.000Z')

function other(side: Side): Side {
  return side === 'home' ? 'away' : 'home'
}

/** One place in goal and one on the pitch: enough to say where they started. */
function lineupOf(playerId: PlayerId | undefined, keeper: boolean): Lineup {
  const id = playerId ?? null
  return { formation: [1], slots: keeper ? [id, null] : [null, id], bench: [] }
}

function sidesOf(served: ServedMatch, playerId: PlayerId): Record<Side, MatchSide> {
  function side(which: Side): MatchSide {
    const label = served[which]
    const mine = served.lineups.find((line) => line.side === which)
    return {
      ...(label.name === undefined ? {} : { name: label.name }),
      ...(label.ordinal === undefined ? {} : { ordinal: label.ordinal }),
      ...(label.colours === undefined ? {} : { colours: label.colours }),
      lineup: lineupOf(mine === undefined ? undefined : playerId, mine?.keeper === true),
    }
  }
  return { home: side('home'), away: side('away') }
}

/**
 * The asker's own lines, then goals with nobody credited up to the score.
 * Their goals and assists are their first side's, as `playerHistory` tells
 * what they did once per match.
 */
function eventsOf(served: ServedMatch, playerId: PlayerId, at: Instant): MatchEvent[] {
  const mine: Side = served.lineups[0]?.side ?? served.loggedSide ?? 'home'
  function teamOf(side: Side) {
    return side === 'home' ? served.homeTeamId : served.awayTeamId
  }
  const events: MatchEvent[] = []
  function base() {
    const seq = events.length
    return {
      id: MatchEventId.parse(`${served.matchId}~${String(seq)}`),
      matchId: served.matchId,
      at,
      seq,
      recordedBy: playerId,
      source: 'admin' as const,
      status: 'official' as const,
    }
  }
  function times(count: number, add: () => void): void {
    for (let index = 0; index < count; index += 1) add()
  }
  times(served.goals, () => {
    events.push({ ...base(), type: 'goal', teamId: teamOf(mine), scorerId: playerId })
  })
  times(served.assists, () => {
    events.push({ ...base(), type: 'goal', teamId: teamOf(mine), assistId: playerId })
  })
  times(served.ownGoals, () => {
    events.push({ ...base(), type: 'ownGoal', teamId: teamOf(mine), playerId })
  })
  for (const card of cardColours) {
    times(served.cards[card], () => {
      events.push({ ...base(), type: 'card', teamId: teamOf(mine), playerId, card })
    })
  }
  times(Math.max(0, served.score[mine] - served.goals - served.assists), () => {
    events.push({ ...base(), type: 'goal', teamId: teamOf(mine) })
  })
  times(Math.max(0, served.score[other(mine)] - served.ownGoals), () => {
    events.push({ ...base(), type: 'goal', teamId: teamOf(other(mine)) })
  })
  return events
}

function timesOf(served: ServedMatch) {
  return {
    ...(served.scheduledAt === undefined ? {} : { scheduledAt: served.scheduledAt }),
    ...(served.startedAt === undefined ? {} : { startedAt: served.startedAt }),
    ...(served.endedAt === undefined ? {} : { endedAt: served.endedAt }),
  }
}

/**
 * The served days as the asker's own rows, ready to join a career's input:
 * `careerOutside`'s, or `career`'s, which serves its days the same way.
 */
export function careerOutsideInput(
  answer: Pick<CareerOutside, 'peladas' | 'championships'>,
  playerId: PlayerId,
): CareerOutsideInput {
  const input: CareerOutsideInput = {
    sessions: [],
    competitions: [],
    matches: [],
    eventsByMatch: new Map(),
    tallies: new Map(),
    attendances: [],
    polls: [],
  }
  for (const day of answer.peladas) {
    input.sessions.push({
      id: day.sessionId,
      groupId: day.groupId,
      ...(day.name === undefined ? {} : { name: day.name }),
      venueId: day.venueId,
      startsAt: day.startsAt,
      playersPerTeam: day.playersPerTeam,
      matchMinutes: day.matchMinutes,
      /* Not served: it is the group's money, and no screen of a career reads it. */
      courtCost: Centavos.parse(0),
      status: 'finished',
    })
    if (day.present) {
      input.attendances.push({
        id: AttendanceId.parse(`${day.sessionId}~${playerId}`),
        sessionId: day.sessionId,
        playerId,
        answer: 'in',
        answeredAt: day.startsAt,
        present: true,
      })
    }
    const inMatches = day.matches.reduce((sum, served) => sum + served.goals, 0)
    if (day.dayGoals > inMatches) {
      input.tallies.set(day.sessionId, {
        id: TallyId.parse(`${day.sessionId}~${playerId}`),
        sessionId: day.sessionId,
        at: day.startsAt,
        seq: 0,
        recordedBy: playerId,
        totalGoals: day.dayGoals,
        scorers: [{ playerId, goals: day.dayGoals }],
      })
    }
    for (let index = 0; index < day.crowns; index += 1) {
      input.polls.push({
        id: PollId.parse(`${day.sessionId}~crown~${String(index)}`),
        sessionId: day.sessionId,
        status: 'closed',
        kind: 'bestPlayer',
        ballots: [{ voterId: playerId, voice: 'player', ranking: [playerId], at: day.startsAt }],
      })
    }
    for (let index = 0; index < day.bestGoals; index += 1) {
      input.polls.push({
        id: PollId.parse(`${day.sessionId}~goal~${String(index)}`),
        sessionId: day.sessionId,
        status: 'closed',
        kind: 'bestGoal',
        votes: [{ voterId: playerId, choiceId: playerId }],
      })
    }
    for (const served of day.matches) {
      input.matches.push({
        id: served.matchId,
        context: {
          kind: 'session',
          sessionId: day.sessionId,
          sides: sidesOf(served, playerId),
        },
        homeTeamId: served.homeTeamId,
        awayTeamId: served.awayTeamId,
        status: 'finished',
        ...timesOf(served),
      })
      const at = served.startedAt ?? served.endedAt ?? served.scheduledAt ?? day.startsAt
      input.eventsByMatch.set(served.matchId, eventsOf(served, playerId, at))
    }
  }
  for (const championship of answer.championships) {
    input.competitions.push({
      id: championship.competitionId,
      name: championship.name,
      groupId: championship.groupId,
      timeZone: championship.timeZone,
      teams: [],
    })
    for (const served of championship.matches) {
      input.matches.push({
        id: served.matchId,
        context: {
          kind: 'competition',
          competitionId: championship.competitionId,
          stageId: served.stageId,
          round: served.round,
          sides: sidesOf(served, playerId),
        },
        homeTeamId: served.homeTeamId,
        awayTeamId: served.awayTeamId,
        status: 'finished',
        ...timesOf(served),
      })
      const at = served.startedAt ?? served.endedAt ?? served.scheduledAt ?? undated
      input.eventsByMatch.set(served.matchId, eventsOf(served, playerId, at))
    }
  }
  return input
}

/** What a career's days say of each day as a whole, beyond the asker's own games. */
type CareerDays = Pick<QueryResult<'career'>, 'peladas' | 'championships'>

/**
 * The asker's days of a served career, game by game (`playerHistory` over
 * `careerOutsideInput`), with what only the whole day knows put back from the
 * answer: how many games it had in all ("3 of 9") and, for a championship's
 * day, when its first game began. An answer without them leaves the days as
 * the asker's own games make them.
 */
export function careerHistory(
  answer: CareerDays,
  input: Parameters<typeof playerHistory>[0],
  row: PlayerStats | undefined,
): PlayerHistoryDay[] {
  const whole = new Map<OccasionKey, { startsAt?: string | null; dayMatches: number }>()
  for (const day of answer.peladas) {
    if (day.dayMatches !== undefined) {
      whole.set(occasionKey({ kind: 'session', sessionId: day.sessionId }), {
        dayMatches: day.dayMatches,
      })
    }
  }
  for (const entry of answer.championships) {
    for (const day of entry.days ?? []) {
      whole.set(
        occasionKey({ kind: 'competition', competitionId: entry.competitionId, day: day.day }),
        { startsAt: day.startsAt, dayMatches: day.dayMatches },
      )
    }
  }
  return playerHistory(input, row).map((day) => {
    const known = whole.get(day.key)
    if (known === undefined) return day
    return {
      ...day,
      dayMatches: known.dayMatches,
      ...(known.startsAt === undefined ? {} : { startsAt: known.startsAt }),
    }
  })
}
