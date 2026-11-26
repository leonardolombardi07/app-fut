import {
  championshipOf,
  goalsCount,
  isPlayed,
  suspensionsOf,
  topScorers,
  type Suspension,
  type ChampionshipView,
  type Competition,
  type CompetitionTeam,
  type Match,
  type MatchEvent,
  type MatchId,
  type Ruling,
  type ScorerRow,
  type TeamId,
} from '@repo/domain'
import { useMemo } from 'react'
import { groupEventsByMatch, useMatchEvents, useMatches, useRulings } from '@/lib/data'

export type Championship = {
  competition: Competition
  /** Its games, discarded ones included, in order of round and time. */
  matches: Match[]
  events: ReadonlyMap<MatchId, readonly MatchEvent[]>
  rulings: Ruling[]
  view: ChampionshipView
  teams: ReadonlyMap<TeamId, CompetitionTeam>
  scorers: ScorerRow[]
  /** Every suspension, served or not. */
  suspensions: Suspension[]
  played: (match: Match) => boolean
}

const noEvents: readonly MatchEvent[] = []

/** Order of a fixture list: by stage, round, time, then id. */
function byPlan(competition: Competition) {
  const stageOrder = new Map(competition.stages.map((stage, index) => [stage.id, index]))
  function place(match: Match): [number, number] {
    return match.context.kind === 'competition'
      ? [stageOrder.get(match.context.stageId) ?? 0, match.context.round]
      : [0, 0]
  }
  return function compare(a: Match, b: Match): number {
    const [stageA, roundA] = place(a)
    const [stageB, roundB] = place(b)
    return (
      stageA - stageB ||
      roundA - roundB ||
      (a.scheduledAt ?? '~').localeCompare(b.scheduledAt ?? '~') ||
      a.id.localeCompare(b.id)
    )
  }
}

/**
 * A championship as every screen reads it: computed once per screen and
 * passed down, like the group's insights. Tables, brackets and the champion
 * are projections of its games, their logs and its rulings.
 */
export function useChampionship(competition: Competition): Championship {
  const all = useMatches()
  const matches = useMemo(
    () =>
      all
        .filter(
          (match) =>
            match.context.kind === 'competition' && match.context.competitionId === competition.id,
        )
        .sort(byPlan(competition)),
    [all, competition],
  )
  const ids = useMemo(() => matches.map((match) => match.id), [matches])
  const log = useMatchEvents(ids)
  const rulings = useRulings(competition.id)
  return useMemo(() => {
    const events = groupEventsByMatch(log)
    /* Goals of a W.O., an award or a game to be replayed are no one's. */
    const counted = new Set(
      matches
        .filter((match) => goalsCount(match, events.get(match.id) ?? noEvents))
        .map((match) => match.id),
    )
    return {
      competition,
      matches,
      events,
      rulings,
      view: championshipOf(competition, matches, events, rulings),
      teams: new Map(competition.teams.map((team) => [team.id, team])),
      scorers: topScorers(log.filter((event) => counted.has(event.matchId))),
      suspensions: suspensionsOf(competition, matches, events, rulings),
      played: (match: Match) => isPlayed(match, events.get(match.id) ?? noEvents),
    }
  }, [competition, matches, log, rulings])
}
