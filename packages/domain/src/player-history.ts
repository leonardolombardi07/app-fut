import { statOutcomeOf } from './decider'
import { competitionTeamOrdinal } from './team-label'
import {
  occasionsOf,
  type GroupStatsInput,
  type Occasion,
  type OccasionKey,
  type PlayResult,
  type PlayerDay,
  type PlayerStats,
  type StatsCompetition,
} from './group-stats'
import { type PlayerId } from './ids'
import {
  creditedGoals,
  effectiveEvents,
  noCards,
  participantsOf,
  scoreOf,
  sideOf,
  sideStart,
  sides,
  tallyPlayers,
  timedMinutes,
  type CardCounts,
  type Match,
  type MatchEvent,
  type MatchSide,
  type Score,
  type Side,
} from './match'
import { positionsOf } from './pitch-zones'
import { type Position } from './player'
import { type Session } from './session'

/*
 * One player's history, match by match: the same occasions and matches as
 * `groupStats` counts (`occasionsOf`), read from one player's side. It is the
 * statistics' own input seen at a finer grain, so a list of games and the
 * numbers above it cannot disagree.
 *
 * Every level of logging stays valid. A day known only by presence or by a
 * total has no match to show; a match with no lineup that names the player in
 * its log shows without a result, since nothing says they played it through.
 */

/** A side of a match as it was worn: what a list needs to name it. */
export type MatchTeam = Pick<MatchSide, 'name' | 'ordinal' | 'colours' | 'avatar'>

/**
 * One match of a player's history, from one side. Someone a lineup puts on
 * both sides (a goalkeeper shared by the two teams) has two, one per side.
 */
export type PlayerMatch = {
  match: Match
  /** Both sides as the match remembers them; a championship game falls back to its teams. */
  teams: Record<Side, MatchTeam | undefined>
  score: Score
  /**
   * The side a lineup puts them on or, with no lineup, the side their goal,
   * assist or card was logged for. `undefined` when the log does not say.
   */
  side: Side | undefined
  /**
   * How it went for them, or `null` when no lineup puts them on the pitch:
   * the match names them but is not one of their `games`.
   */
  result: PlayResult | null
  goals: number
  assists: number
  ownGoals: number
  cards: CardCounts
  /** The match's length for whoever played it, where the clock timed it. */
  minutes: number | undefined
  /** Whether they started in goal. */
  keeper: boolean
  /**
   * Where the lineup had them start (`positionsOf`). Absent for who came in
   * later, with no lineup, and from an API before it.
   */
  position?: Position | undefined
}

/** One occasion a player played, with their matches of it. */
export type PlayerHistoryDay = {
  key: OccasionKey
  occasion: Occasion
  /** The pelada's start, or the day's first game; `null` for undated games. */
  startsAt: string | null
  /** The pelada itself, on a pelada's day. */
  session: Session | undefined
  /** The championship, on a championship's day. */
  competition: StatsCompetition | undefined
  /** The day as the statistics count it: goals are the larger of matches and the day's total. */
  totals: PlayerDay
  /**
   * Their matches in played order. Empty on a day known by presence or a
   * total alone: they were there, and nothing says in which matches.
   */
  matches: readonly PlayerMatch[]
  /** Finished matches of the day, theirs or not: "3 of 9". */
  dayMatches: number
}

/** Where a player shows in a match's log, when no lineup says. */
function loggedSide(
  match: Match,
  events: readonly MatchEvent[],
  playerId: PlayerId,
): Side | undefined {
  /* Credited goals first: a confirmed claim names a scorer the goal line itself does not. */
  const lines = [
    ...creditedGoals(events).filter(
      (goal) => goal.scorerId === playerId || goal.assistId === playerId,
    ),
    ...effectiveEvents(events).filter(
      (event) => (event.type === 'card' || event.type === 'ownGoal') && event.playerId === playerId,
    ),
  ]
  for (const line of lines) {
    if (line.teamId === match.homeTeamId) return 'home'
    if (line.teamId === match.awayTeamId) return 'away'
  }
  return undefined
}

function teamOf(
  match: Match,
  side: Side,
  competition: StatsCompetition | undefined,
): MatchTeam | undefined {
  const worn = match.context.sides?.[side]
  if (worn) return worn
  const teamId = side === 'home' ? match.homeTeamId : match.awayTeamId
  const team = competition?.teams.find((row) => row.id === teamId)
  if (competition === undefined || team === undefined) return undefined
  return sideOf(team, competitionTeamOrdinal(competition, team.id))
}

/**
 * A player's days and matches over the same input `groupStats` read, oldest
 * first. Pass the player's row of that `groupStats`: the days are its
 * occasions, so presence and day totals count here exactly as they do there.
 * The matches with a `result` are the row's `games`, one for one.
 */
export function playerHistory(
  input: Pick<GroupStatsInput, 'sessions' | 'competitions' | 'matches' | 'eventsByMatch'>,
  row: PlayerStats | undefined,
): PlayerHistoryDay[] {
  if (!row) return []
  const { playerId } = row
  const competitionById = new Map(input.competitions.map((each) => [each.id, each]))
  const days: PlayerHistoryDay[] = []
  for (const bucket of occasionsOf(input)) {
    const totals = row.byOccasion.get(bucket.key)
    if (!totals) continue
    const competition =
      bucket.occasion.kind === 'competition'
        ? competitionById.get(bucket.occasion.competitionId)
        : undefined
    const matches: PlayerMatch[] = []
    for (const match of bucket.matches) {
      const events = input.eventsByMatch.get(match.id) ?? []
      const played = participantsOf(match, events)
      /*
       * Each side a lineup puts them on is a game of theirs, as the statistics
       * count it: someone in goal for both sides played it twice, with both results.
       */
      const lineupSides = sides.filter((side) => played[side].includes(playerId))
      const tally = tallyPlayers(events).get(playerId)
      if (lineupSides.length === 0 && tally === undefined) continue
      const score = scoreOf(match, events)
      const outcome = statOutcomeOf(match, events)
      const teams = {
        home: teamOf(match, 'home', competition),
        away: teamOf(match, 'away', competition),
      }
      /* What they did is told once, on the first line of the match. */
      const did = {
        goals: tally?.goals ?? 0,
        assists: tally?.assists ?? 0,
        ownGoals: tally?.ownGoals ?? 0,
        cards: tally?.cards ?? noCards(),
      }
      if (lineupSides.length === 0) {
        matches.push({
          match,
          teams,
          score,
          side: loggedSide(match, events, playerId),
          result: null,
          ...did,
          minutes: undefined,
          keeper: false,
        })
        continue
      }
      lineupSides.forEach((side, index) => {
        const lineup = sideStart(match, events, side)?.lineup
        const slot = lineup?.slots.indexOf(playerId) ?? -1
        const position = lineup === undefined ? undefined : positionsOf(lineup)[slot]
        matches.push({
          match,
          teams,
          score,
          side,
          result: outcome === 'draw' ? 'drawn' : outcome === side ? 'won' : 'lost',
          ...(index === 0 ? did : { goals: 0, assists: 0, ownGoals: 0, cards: noCards() }),
          minutes: timedMinutes(match),
          keeper: slot === 0,
          ...(position === undefined ? {} : { position }),
        })
      })
    }
    days.push({
      key: bucket.key,
      occasion: bucket.occasion,
      startsAt: bucket.startsAt,
      session: bucket.session,
      competition,
      totals,
      matches,
      dayMatches: bucket.matches.length,
    })
  }
  return days
}
