import {
  groupStats,
  type Competition,
  type GroupId,
  type GroupStats,
  type GroupStatsInput,
  type Match,
  type MatchEvent,
  type MatchId,
  type Session,
} from '@repo/domain'
import { useCallback, useMemo } from 'react'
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
import { allows, onWeekday, weekdays, type Sources, type Weekday } from './scope'

export type StatsView = {
  stats: GroupStats
  /**
   * What `stats` was computed from: the period's peladas, championships and
   * matches after every filter. A finer reading of the same period (one
   * player's games, `playerHistory`) takes it, so it counts what `stats` did.
   */
  input: GroupStatsInput
  /** The whole history, whatever the period: what a running total counts from. */
  allTime: GroupStats
  /** Years with a finished day, newest first: the period chips. */
  years: readonly number[]
  /** Whether the group has any finished day at all, in any period. */
  everPlayed: boolean
  /** Whether the group has championship games to count: only then are they worth offering. */
  hasCompetitions: boolean
  /** What the filters offer to pick from in the period, whatever is picked. */
  options: SourceOptions
}

export type SourceOptions = {
  /** The period's finished peladas, newest first. */
  sessions: readonly Session[]
  /** The championships with a counted game in the period, newest game first. */
  competitions: readonly Competition[]
  /** The days of the week something was played on in the period, Sunday first. */
  weekdays: readonly Weekday[]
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
  sources: Sources,
): StatsView
/**
 * Players' rows only (see `GroupStatsInput.detail`), for a profile or the
 * home: no pairs, no rivalries and no whole-history pass.
 */
export function useStats(
  groupId: GroupId,
  insights: GroupInsights,
  period: Period,
  sources: Sources,
  detail: 'players',
): Omit<StatsView, 'allTime'>
export function useStats(
  groupId: GroupId,
  insights: GroupInsights,
  period: Period,
  sources: Sources,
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
  /* Every pick below reads these, so the lists and the numbers agree. */
  const chosenSessions = useMemo(
    () =>
      finished.filter(
        (session) => allows(sources.sessions, session.id) && onWeekday(sources, session.startsAt),
      ),
    [finished, sources],
  )
  const chosenCompetitions = useMemo(
    () =>
      championships.competitions.filter((competition) =>
        allows(sources.competitions, competition.id),
      ),
    [championships.competitions, sources.competitions],
  )
  /** A championship game counts on its day of the week; one with no date only with every day. */
  const onDay = useCallback(
    (match: Match): boolean => {
      if (match.context.kind === 'session') return true
      const at = playedAt(match)
      return at === undefined ? sources.weekdays.size === 0 : onWeekday(sources, at)
    },
    [sources],
  )
  const chosenMatches = useMemo(() => allMatches.filter(onDay), [allMatches, onDay])
  const years = useMemo(() => {
    const dates = [
      ...chosenSessions.map((session) => session.startsAt),
      ...(chosenCompetitions.length === 0
        ? []
        : championships.matches.flatMap((match) =>
            match.context.kind === 'competition' &&
            allows(sources.competitions, match.context.competitionId) &&
            onDay(match)
              ? (playedAt(match) ?? [])
              : [],
          )),
    ]
    return [...new Set(dates.map((date) => new Date(date).getFullYear()))].sort((a, b) => b - a)
  }, [chosenSessions, chosenCompetitions, championships.matches, sources.competitions, onDay])
  const options = useMemo((): SourceOptions => {
    const today = new Date(now())
    const sessionsInPeriod = finished
      .filter((session) => within(period, session.startsAt, today))
      .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
    const latest = new Map<string, string>()
    const days = new Set<number>(
      sessionsInPeriod.map((session) => new Date(session.startsAt).getDay()),
    )
    for (const match of championships.matches) {
      if (match.context.kind !== 'competition') continue
      const at = playedAt(match)
      if (at === undefined || (period.kind !== 'all' && !within(period, at, today))) continue
      days.add(new Date(at).getDay())
      const id = match.context.competitionId
      const known = latest.get(id)
      if (known === undefined || at > known) latest.set(id, at)
    }
    return {
      sessions: sessionsInPeriod,
      competitions: championships.competitions
        .filter((competition) => latest.has(competition.id))
        .sort((a, b) => (latest.get(b.id) ?? '').localeCompare(latest.get(a.id) ?? '')),
      weekdays: weekdaysIn(days),
    }
  }, [finished, championships.matches, championships.competitions, period])
  const input = useMemo((): GroupStatsInput => {
    const today = new Date(now())
    const inPeriod: Session[] = chosenSessions.filter((session) =>
      within(period, session.startsAt, today),
    )
    /* A period cuts a championship by the date of each game, not as a whole. */
    const periodMatches = chosenMatches.filter((match) => {
      if (match.context.kind === 'session') return true
      const at = playedAt(match)
      return period.kind === 'all' || (at !== undefined && within(period, at, today))
    })
    return {
      sessions: inPeriod,
      competitions: chosenCompetitions,
      matches: periodMatches,
      eventsByMatch: allEvents,
      tallies,
      attendances,
      polls,
      detail,
    }
  }, [
    detail,
    chosenSessions,
    chosenCompetitions,
    chosenMatches,
    period,
    allEvents,
    tallies,
    attendances,
    polls,
  ])
  const stats = useMemo(() => groupStats(input), [input])
  const allTime = useMemo(
    () =>
      /* Nobody reading players' rows reads a running total: skip the second pass. */
      period.kind === 'all' || detail === 'players'
        ? stats
        : groupStats({
            sessions: chosenSessions,
            competitions: chosenCompetitions,
            matches: chosenMatches,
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
      chosenSessions,
      chosenCompetitions,
      chosenMatches,
      allEvents,
      tallies,
      attendances,
      polls,
    ],
  )
  return {
    stats,
    input,
    allTime,
    years,
    everPlayed: finished.length > 0 || championships.matches.length > 0,
    hasCompetitions: championships.matches.length > 0,
    options,
  }
}

function weekdaysIn(days: ReadonlySet<number>): Weekday[] {
  return weekdays.filter((day) => days.has(day))
}
