import {
  goalsCount,
  loggingReview,
  teamRoster,
  type Competition,
  type LoggingReview,
  type Match,
  type MatchEvent,
  type MatchId,
} from '@repo/domain'
import { useMemo } from 'react'
import { cupSubject, groupEventsByMatch, useMatchEvents, useMatches } from '@/lib/data'

const noEvents: readonly MatchEvent[] = []

/**
 * No lineups to judge, since a game takes its sides from the rosters at
 * kick-off. Claims are not offered on a championship game, so they are left
 * out too: every item leads to where it is fixed.
 */
export function useChampionshipReview(
  competition: Competition,
  matches: readonly Match[],
  events: ReadonlyMap<MatchId, readonly MatchEvent[]>,
): LoggingReview {
  return useMemo(() => {
    const rosters = new Map(competition.teams.map((team) => [team.id, teamRoster(team)]))
    const review = loggingReview({
      matches: matches.filter(
        (match) =>
          match.status === 'finished' && goalsCount(match, events.get(match.id) ?? noEvents),
      ),
      eventsByMatch: events,
      rosters,
      over: false,
      lineups: false,
    })
    const items = review.items.filter((item) => item.kind !== 'pendingClaims')
    return {
      ...review,
      items,
      count: items.filter((item) => item.severity !== 'info').length,
    }
  }, [competition.teams, matches, events])
}

/** Reads only the games and their logs. */
export function useHeaderReview(competition: Competition): LoggingReview {
  const cup = useMemo(() => [cupSubject(competition.id)], [competition.id])
  const all = useMatches(cup)
  const matches = useMemo(
    () =>
      all.filter(
        (match) =>
          match.context.kind === 'competition' && match.context.competitionId === competition.id,
      ),
    [all, competition.id],
  )
  const ids = useMemo(() => matches.map((match) => match.id), [matches])
  const log = useMatchEvents(cup, ids)
  const events = useMemo(() => groupEventsByMatch(log), [log])
  return useChampionshipReview(competition, matches, events)
}
