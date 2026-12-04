import {
  currentTallies,
  dayLeaders,
  dayNumbers,
  dayTable,
  summarizeDay,
  type Match,
  type MatchEvent,
  type MatchId,
  type SessionId,
} from '@repo/domain'
import { useMemo } from 'react'
import {
  groupEventsByMatch,
  useMatchEvents,
  useMatches,
  useSessionTeams,
  useTallies,
} from '@/lib/data'

/** When it was played; for one entered later, when it was entered. */
function playedAt(match: Match): string {
  return match.startedAt ?? match.endedAt ?? ''
}

/**
 * Oldest first. At module scope because React Compiler cannot yet lower `??`
 * inside `||` in a component or hook.
 */
function byPlayed(a: Match, b: Match): number {
  return playedAt(a).localeCompare(playedAt(b)) || a.id.localeCompare(b.id)
}

/**
 * Everything recorded about one session: its teams now, its matches oldest
 * first (without the discarded), their logs, the day's summary, its leaders,
 * its other numbers and its table.
 */
export function useSessionPlay(sessionId: SessionId) {
  const unsortedTeams = useSessionTeams(sessionId)
  /* The board's order, everywhere teams are listed. */
  const teams = useMemo(
    () => [...unsortedTeams].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id)),
    [unsortedTeams],
  )
  const allMatches = useMatches()
  const matches = useMemo(
    () =>
      allMatches
        .filter(
          (match) =>
            match.context.kind === 'session' &&
            match.context.sessionId === sessionId &&
            match.status !== 'discarded',
        )
        .sort(byPlayed),
    [allMatches, sessionId],
  )
  const matchIds = useMemo(() => matches.map((match) => match.id), [matches])
  const events = useMatchEvents(matchIds)
  const eventsByMatch = useMemo<Map<MatchId, MatchEvent[]>>(
    () => groupEventsByMatch(events),
    [events],
  )
  const sessionIds = useMemo(() => [sessionId], [sessionId])
  const allTallies = useTallies(sessionIds)
  const tally = useMemo(() => currentTallies(allTallies).get(sessionId), [allTallies, sessionId])
  const day = useMemo(
    () => summarizeDay(matches, eventsByMatch, tally),
    [matches, eventsByMatch, tally],
  )
  const leaders = useMemo(
    () => dayLeaders(matches, eventsByMatch, tally),
    [matches, eventsByMatch, tally],
  )
  const numbers = useMemo(
    () => dayNumbers(matches, eventsByMatch, day.scorers.length),
    [matches, eventsByMatch, day.scorers.length],
  )
  const table = useMemo(() => dayTable(matches, eventsByMatch), [matches, eventsByMatch])
  return { teams, matches, eventsByMatch, tally, day, leaders, numbers, table }
}

export type SessionPlay = ReturnType<typeof useSessionPlay>
