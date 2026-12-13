import {
  currentTallies,
  groupStats,
  type Competition,
  type GroupStats,
  type GroupStatsInput,
  type Match,
  type MatchEvent,
  type MatchId,
  type Session,
} from '@repo/domain'
import { useMemo } from 'react'
import {
  daySubject,
  groupEventsByMatch,
  useAttendancesOfSessions,
  useMatches,
  useMatchEvents,
  usePollsOfSessions,
  useTallies,
} from '@/lib/data'

/*
 * The same projection the group's screen runs, narrowed to one subject, so
 * the numbers on the pelada's page and in the group's table never disagree.
 */

/**
 * A finer reading of the same games (`playerHistory`) takes `input`, so it
 * counts what the statistics did.
 */
export type SubjectStats = { stats: GroupStats; input: GroupStatsInput }

function statsOf(input: GroupStatsInput): SubjectStats {
  return { stats: groupStats(input), input }
}

/** Finished matches only, while it is played and after. */
export function useSessionStats(session: Session): SubjectStats {
  const ids = useMemo(() => [session.id], [session.id])
  const day = useMemo(() => [daySubject(session.id)], [session.id])
  const allMatches = useMatches(day)
  const matches = useMemo(
    () =>
      allMatches.filter(
        (match) =>
          match.status === 'finished' &&
          match.context.kind === 'session' &&
          match.context.sessionId === session.id,
      ),
    [allMatches, session.id],
  )
  const matchIds = useMemo(() => matches.map((match) => match.id), [matches])
  const events = useMatchEvents(day, matchIds)
  const tallies = useTallies(ids)
  const attendances = useAttendancesOfSessions(ids)
  const polls = usePollsOfSessions(ids)
  return useMemo(
    () =>
      statsOf({
        sessions: [session],
        competitions: [],
        matches,
        eventsByMatch: groupEventsByMatch(events),
        tallies: currentTallies(tallies),
        attendances,
        polls,
      }),
    [session, matches, events, tallies, attendances, polls],
  )
}

/** From the games and logs its screens already hold. */
export function useCompetitionStats(
  competition: Competition,
  matches: readonly Match[],
  events: ReadonlyMap<MatchId, readonly MatchEvent[]>,
): SubjectStats {
  return useMemo(
    () =>
      statsOf({
        sessions: [],
        competitions: [competition],
        matches,
        eventsByMatch: events,
        tallies: new Map(),
        attendances: [],
        polls: [],
      }),
    [competition, matches, events],
  )
}
