import { type Kit, type MatchEvent, type MatchId, type SessionId } from '@repo/domain'
import { useMemo } from 'react'
import { groupEventsByMatch, useMatchEvents, useMatches, useSessionTeams } from '@/lib/data'

const kitOrder: readonly Kit[] = ['blue', 'orange', 'green', 'yellow', 'white', 'black']

/** The teams, matches and event log of one session, oldest match first. */
export function useSessionPlay(sessionId: SessionId) {
  const unsortedTeams = useSessionTeams(sessionId)
  /* Stable order by kit, so pickers and lists do not shuffle between renders. */
  const teams = useMemo(
    () => [...unsortedTeams].sort((a, b) => kitOrder.indexOf(a.kit) - kitOrder.indexOf(b.kit)),
    [unsortedTeams],
  )
  const allMatches = useMatches()
  const matches = useMemo(
    () =>
      allMatches
        .filter(
          (match) => match.context.kind === 'session' && match.context.sessionId === sessionId,
        )
        .sort((a, b) => (a.startedAt ?? '').localeCompare(b.startedAt ?? '')),
    [allMatches, sessionId],
  )
  const matchIds = useMemo(() => matches.map((match) => match.id), [matches])
  const events = useMatchEvents(matchIds)
  const eventsByMatch = useMemo<Map<MatchId, MatchEvent[]>>(
    () => groupEventsByMatch(events),
    [events],
  )
  return { teams, matches, events, eventsByMatch }
}
