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
import { calendarDateIn, useClockZone } from '@/lib/local-time'
import { within, type Period } from './period'
import { allows, onWeekday, weekdays, type Sources, type Weekday } from './scope'

export type StatsView = {
  stats: GroupStats
  /** What `stats` was computed from: a finer reading (`playerHistory`) takes it, so it counts what `stats` did. */
  input: GroupStatsInput
  /** The whole history, whatever the period: what a running total counts from. */
  allTime: Pick<GroupStats, 'players'>
  /** Newest first. */
  years: readonly number[]
  everPlayed: boolean
  /** Only then are championship games worth offering. */
  hasCompetitions: boolean
  /** In the period, whatever is picked. */
  options: SourceOptions
}

export type SourceOptions = {
  /** Newest first. */
  sessions: readonly Session[]
  /** With a counted game in the period, newest game first. */
  competitions: readonly Competition[]
  /** Sunday first. */
  weekdays: readonly Weekday[]
}

/** Kick-off, else its time, else its end. */
function playedAt(match: Match): string | undefined {
  return match.startedAt ?? match.scheduledAt ?? match.endedAt
}

/** The peladas' logs come with the insights; these are read here because only the statistics count championship games. */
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

/** Reads the peladas' history from the screen's insights, so nothing is queried twice. */
export function useStats(
  groupId: GroupId,
  insights: GroupInsights,
  period: Period,
  sources: Sources,
): StatsView
/** Players' rows only (see `GroupStatsInput.detail`): no pairs, no rivalries and no whole-history pass. */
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
  const timeZone = useClockZone()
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
        (session) =>
          allows(sources.sessions, session.id) && onWeekday(sources, session.startsAt, timeZone),
      ),
    [finished, sources, timeZone],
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
      return at === undefined ? sources.weekdays.size === 0 : onWeekday(sources, at, timeZone)
    },
    [sources, timeZone],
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
    return [...new Set(dates.map((date) => calendarDateIn(date, timeZone).getFullYear()))].sort(
      (a, b) => b - a,
    )
  }, [
    chosenSessions,
    chosenCompetitions,
    championships.matches,
    sources.competitions,
    onDay,
    timeZone,
  ])
  const options = useMemo((): SourceOptions => {
    const today = calendarDateIn(now(), timeZone)
    const sessionsInPeriod = finished
      .filter((session) => within(period, session.startsAt, today, timeZone))
      .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
    const latest = new Map<string, string>()
    const days = new Set<number>(
      sessionsInPeriod.map((session) => calendarDateIn(session.startsAt, timeZone).getDay()),
    )
    for (const match of championships.matches) {
      if (match.context.kind !== 'competition') continue
      const at = playedAt(match)
      if (at === undefined || (period.kind !== 'all' && !within(period, at, today, timeZone))) {
        continue
      }
      days.add(calendarDateIn(at, timeZone).getDay())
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
  }, [finished, championships.matches, championships.competitions, period, timeZone])
  const input = useMemo((): GroupStatsInput => {
    const today = calendarDateIn(now(), timeZone)
    const inPeriod: Session[] = chosenSessions.filter((session) =>
      within(period, session.startsAt, today, timeZone),
    )
    /* A period cuts a championship by the date of each game, not as a whole. */
    const periodMatches = chosenMatches.filter((match) => {
      if (match.context.kind === 'session') return true
      const at = playedAt(match)
      return period.kind === 'all' || (at !== undefined && within(period, at, today, timeZone))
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
    timeZone,
  ])
  const stats = useMemo(() => sharedGroupStats(input), [input])
  const allTime = useMemo(
    () =>
      /* Nobody reading players' rows reads a running total: skip the second pass. */
      period.kind === 'all' || detail === 'players'
        ? stats
        : sharedGroupStats({
            sessions: chosenSessions,
            competitions: chosenCompetitions,
            matches: chosenMatches,
            eventsByMatch: allEvents,
            tallies,
            attendances,
            polls,
            /* No pairs, trios or rivalries, the costly part. */
            detail: 'players',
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

/** The last results, whoever asked: a screen and the player opened beside it ask for the same. */
const computed: { input: GroupStatsInput; stats: GroupStats }[] = []
const kept = 8

/**
 * `groupStats`, computed once for the same input across every caller. Each
 * caller builds its own arrays and maps, so inputs are compared by their rows.
 */
function sharedGroupStats(input: GroupStatsInput): GroupStats {
  const index = computed.findIndex((entry) => sameInput(entry.input, input))
  const hit = computed[index]
  if (hit) {
    computed.splice(index, 1)
    computed.unshift(hit)
    return hit.stats
  }
  const stats = groupStats(input)
  computed.unshift({ input, stats })
  computed.length = Math.min(computed.length, kept)
  return stats
}

/** How each field compares: a field added to the input is a type error here until it is. */
const sameField: {
  [Key in keyof Required<GroupStatsInput>]: (
    a: GroupStatsInput[Key],
    b: GroupStatsInput[Key],
  ) => boolean
} = {
  sessions: sameRows,
  competitions: sameRows,
  matches: sameRows,
  attendances: sameRows,
  polls: sameRows,
  tallies: (a, b) => sameEntries(a, b, Object.is),
  eventsByMatch: (a, b) => sameEntries(a, b, sameRows),
  detail: (a, b) => (a ?? 'full') === (b ?? 'full'),
}

function sameInput(a: GroupStatsInput, b: GroupStatsInput): boolean {
  return (
    sameField.detail(a.detail, b.detail) &&
    sameField.sessions(a.sessions, b.sessions) &&
    sameField.competitions(a.competitions, b.competitions) &&
    sameField.matches(a.matches, b.matches) &&
    sameField.attendances(a.attendances, b.attendances) &&
    sameField.polls(a.polls, b.polls) &&
    sameField.tallies(a.tallies, b.tallies) &&
    sameField.eventsByMatch(a.eventsByMatch, b.eventsByMatch)
  )
}

/** Rows read through a caller's own live query are copies, so they are compared by value. */
function sameRows(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a === b || (a.length === b.length && a.every((row, index) => equal(row, b[index])))
}

/** Deep equality of rows as the API gives them: plain objects, arrays and primitives. */
function equal(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && sameRows(a, b)
  }
  const keys = Object.keys(a)
  if (keys.length !== Object.keys(b).length) return false
  return keys.every((key) => key in b && equal(Reflect.get(a, key), Reflect.get(b, key)))
}

function sameEntries<Key, Value>(
  a: ReadonlyMap<Key, Value>,
  b: ReadonlyMap<Key, Value>,
  same: (a: Value, b: Value) => boolean,
): boolean {
  if (a === b) return true
  if (a.size !== b.size) return false
  for (const [key, value] of a) {
    const other = b.get(key)
    if (other === undefined || !same(value, other)) return false
  }
  return true
}

function weekdaysIn(days: ReadonlySet<number>): Weekday[] {
  return weekdays.filter((day) => days.has(day))
}
