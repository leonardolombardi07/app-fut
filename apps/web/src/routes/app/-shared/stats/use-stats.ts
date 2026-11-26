import {
  groupStats,
  type Competition,
  type GroupId,
  type GroupStats,
  type Match,
  type MatchEvent,
  type MatchId,
  type Session,
  type StatsScope,
} from '@repo/domain'
import { useMemo } from 'react'
import {
  groupEventsByMatch,
  now,
  useGroupCompetitions,
  useMatchEvents,
  useMatches,
  usePollsOfSessions,
  useSessions,
  type GroupInsights,
} from '@/lib/data'
import { within, type Period } from './period'

export type StatsView = {
  stats: GroupStats
  /** The whole history, whatever the period: what a running total counts from. */
  allTime: GroupStats
  /** Years with a finished day, newest first: the period chips. */
  years: readonly number[]
  /** Whether the group has any finished day at all, in any period. */
  everPlayed: boolean
  /** Whether the group has championship games to count: only then is the scope worth offering. */
  hasCompetitions: boolean
}

/** When a championship game was played, for the period: kick-off, else its time, else its end. */
function playedAt(match: Match): string | undefined {
  return match.startedAt ?? match.scheduledAt ?? match.endedAt
}

/**
 * The finished games of the group's championships, and their logs. The
 * peladas' logs come with the insights; these are read here because only the
 * statistics count championship games.
 */
function useCompetitionHistory(groupId: GroupId): {
  competitions: readonly Competition[]
  matches: readonly Match[]
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>
} {
  const competitions = useGroupCompetitions(groupId)
  const allMatches = useMatches()
  const matches = useMemo(() => {
    const ids = new Set(competitions.map((competition) => competition.id))
    return allMatches.filter(
      (match) =>
        match.status === 'finished' &&
        match.context.kind === 'competition' &&
        ids.has(match.context.competitionId),
    )
  }, [allMatches, competitions])
  const matchIds = useMemo(() => matches.map((match) => match.id), [matches])
  const events = useMatchEvents(matchIds)
  const eventsByMatch = useMemo(() => groupEventsByMatch(events), [events])
  return { competitions, matches, eventsByMatch }
}

/**
 * The group's statistics over a period and a scope. Reads the peladas' history
 * the screen's insights already hold, so nothing is queried twice; the polls
 * and the championships' games are new.
 */
export function useStats(
  groupId: GroupId,
  insights: GroupInsights,
  period: Period,
  scope: StatsScope,
): StatsView
/**
 * Players' rows only (see `GroupStatsInput.detail`), for a profile or the
 * home: no pairs, no rivalries and no whole-history pass.
 */
export function useStats(
  groupId: GroupId,
  insights: GroupInsights,
  period: Period,
  scope: StatsScope,
  detail: 'players',
): Omit<StatsView, 'allTime'>
export function useStats(
  groupId: GroupId,
  insights: GroupInsights,
  period: Period,
  scope: StatsScope,
  detail: 'full' | 'players' = 'full',
): StatsView {
  const sessions = useSessions(groupId)
  const finishedIds = useMemo(() => [...insights.history.finished], [insights.history.finished])
  const polls = usePollsOfSessions(finishedIds)
  const { matches, eventsByMatch, tallies, attendances } = insights.history
  const championships = useCompetitionHistory(groupId)
  const finished = useMemo(
    () => sessions.filter((session) => session.status === 'finished'),
    [sessions],
  )
  /* One log for both: match ids never collide between peladas and championships. */
  const allMatches = useMemo(
    () => [...matches, ...championships.matches],
    [matches, championships.matches],
  )
  const allEvents = useMemo(
    () => new Map([...eventsByMatch, ...championships.eventsByMatch]),
    [eventsByMatch, championships.eventsByMatch],
  )
  const withSessions = scope !== 'competitions'
  const withCompetitions = scope !== 'sessions'
  const years = useMemo(() => {
    const dates = [
      ...(withSessions ? finished.map((session) => session.startsAt) : []),
      ...(withCompetitions ? championships.matches.flatMap((match) => playedAt(match) ?? []) : []),
    ]
    return [...new Set(dates.map((date) => new Date(date).getFullYear()))].sort((a, b) => b - a)
  }, [withSessions, withCompetitions, finished, championships.matches])
  const stats = useMemo(() => {
    const today = new Date(now())
    const inPeriod: Session[] = withSessions
      ? finished.filter((session) => within(period, session.startsAt, today))
      : []
    /* A period cuts a championship by the date of each game, not as a whole. */
    const periodMatches = allMatches.filter((match) => {
      if (match.context.kind === 'session') return true
      const at = playedAt(match)
      return period.kind === 'all' || (at !== undefined && within(period, at, today))
    })
    return groupStats({
      sessions: inPeriod,
      competitions: withCompetitions ? championships.competitions : [],
      matches: periodMatches,
      eventsByMatch: allEvents,
      tallies,
      attendances,
      polls,
      detail,
    })
  }, [
    detail,
    withSessions,
    withCompetitions,
    finished,
    period,
    allMatches,
    championships.competitions,
    allEvents,
    tallies,
    attendances,
    polls,
  ])
  const allTime = useMemo(
    () =>
      /* Nobody reading players' rows reads a running total: skip the second pass. */
      period.kind === 'all' || detail === 'players'
        ? stats
        : groupStats({
            sessions: withSessions ? finished : [],
            competitions: withCompetitions ? championships.competitions : [],
            matches: allMatches,
            eventsByMatch: allEvents,
            tallies,
            attendances,
            polls,
            detail,
          }),
    [
      detail,
      period.kind,
      stats,
      withSessions,
      withCompetitions,
      finished,
      championships.competitions,
      allMatches,
      allEvents,
      tallies,
      attendances,
      polls,
    ],
  )
  return {
    stats,
    allTime,
    years,
    everPlayed: finished.length > 0 || championships.matches.length > 0,
    hasCompetitions: championships.matches.length > 0,
  }
}
