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
import { groupEventsByMatch, useMatchEvents, useMatches } from '@/lib/data'

const noEvents: readonly MatchEvent[] = []

/*
 * A championship's review: no day total and no presence, and no lineups to
 * judge, since a game takes its sides from the rosters at kick-off (a game's
 * page says when a side has nobody, in its "Complete o jogo" card). Claims
 * are not offered on a championship game, so they are left out too: every
 * item leads to where it is fixed.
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

/** The review for the header's icon, reading only the games and their logs. */
export function useHeaderReview(competition: Competition): LoggingReview {
  const all = useMatches()
  const matches = useMemo(
    () =>
      all.filter(
        (match) =>
          match.context.kind === 'competition' && match.context.competitionId === competition.id,
      ),
    [all, competition.id],
  )
  const ids = useMemo(() => matches.map((match) => match.id), [matches])
  const log = useMatchEvents(ids)
  const events = useMemo(() => groupEventsByMatch(log), [log])
  return useChampionshipReview(competition, matches, events)
}
