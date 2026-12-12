import {
  groupTimeZone,
  type Competition,
  type GroupId,
  type GroupStats,
  type PlayerHistoryDay,
  type PlayerId,
  type QueryInput,
  type Session,
} from '@repo/domain'
import { useMemo } from 'react'
import { useAskGroupStats, useGroup, useGroupStats, useNow, useSessions } from '@/lib/data'
import { wallClockIn } from '@/lib/local-time'
import { daysOf, type Period } from './period'
import { weekdays, type Choice, type Sources, type Weekday } from './scope'

/*
 * A group's statistics as the server counts them from its finished days
 * (`groupStats`). The period is on the group's calendar (`groupTimeZone`), so
 * "this year" ends at the group's midnight, wherever the device is and
 * whichever page asks (a championship's page is on the championship's clock).
 */

export type StatsView = {
  stats: GroupStats
  /** The whole history, whatever the period: what a running total counts from. */
  allTime: Pick<GroupStats, 'players'>
  /** Newest first. */
  years: readonly number[]
  everPlayed: boolean
  /** Only then are championship games worth offering. */
  hasCompetitions: boolean
  /** In the period, whatever is picked. */
  options: SourceOptions
  /** The asked player's days in what counts, as their games list reads them. */
  history: readonly PlayerHistoryDay[] | undefined
}

export type SourceOptions = {
  /** Newest first. */
  sessions: readonly Pick<Session, 'id' | 'startsAt' | 'name'>[]
  /** With a counted game in the period, newest game first. */
  competitions: readonly Pick<Competition, 'id' | 'name'>[]
  /** Sunday first. */
  weekdays: readonly Weekday[]
}

function idsOf<Id extends string>(choice: Choice<Id>): Id[] | undefined {
  switch (choice.kind) {
    case 'all':
      return undefined
    case 'none':
      return []
    case 'some':
      return [...choice.ids].sort()
  }
}

/**
 * The question every screen asks the same way, so two screens asking for the
 * same numbers share one answer: ids sorted, an empty pick as no ids.
 */
function askOf(
  groupId: GroupId,
  period: Period,
  sources: Sources,
  detail: 'full' | 'players',
  playerId: PlayerId | undefined,
  today: Date,
  zone: string,
): QueryInput<'groupStats'> {
  const sessionIds = idsOf(sources.sessions)
  const competitionIds = idsOf(sources.competitions)
  return {
    groupId,
    detail,
    zone,
    ...daysOf(period, today),
    ...(sessionIds === undefined ? {} : { sessionIds }),
    ...(competitionIds === undefined ? {} : { competitionIds }),
    ...(sources.weekdays.size === 0 ? {} : { weekdays: [...sources.weekdays].sort() }),
    ...(playerId === undefined ? {} : { playerId }),
  }
}

function isWeekday(day: number): day is Weekday {
  return weekdays.some((weekday) => weekday === day)
}

/**
 * Asks for what `useStats(groupId, period, sources)` will read, without
 * waiting: for a screen whose statistics mount below reads that suspend.
 */
export function useAskStats(groupId: GroupId, period: Period, sources: Sources): void {
  /* The same question as `useStats`, zone included, or the two share no answer. */
  const zone = groupTimeZone(useGroup(groupId))
  const today = wallClockIn(useNow(), zone).day
  const ask = useMemo(
    () => askOf(groupId, period, sources, 'full', undefined, new Date(`${today}T12:00:00`), zone),
    [groupId, period, sources, today, zone],
  )
  useAskGroupStats(ask)
}

/** The group's statistics over a period and a pick of peladas, championships and days of the week. */
export function useStats(
  groupId: GroupId,
  period: Period,
  sources: Sources,
  detail?: 'full',
  /** Their games in what counts come with it (`history`). */
  playerId?: PlayerId,
): StatsView
/** Players' rows only: no pairs, no rivalries and no running total. */
export function useStats(
  groupId: GroupId,
  period: Period,
  sources: Sources,
  detail: 'players',
  playerId?: PlayerId,
): Omit<StatsView, 'allTime'>
export function useStats(
  groupId: GroupId,
  period: Period,
  sources: Sources,
  detail: 'full' | 'players' = 'full',
  playerId?: PlayerId,
): StatsView {
  /* The day, not the instant: the question stays the same all day. */
  const zone = groupTimeZone(useGroup(groupId))
  const today = wallClockIn(useNow(), zone).day
  const ask = useMemo(
    () => askOf(groupId, period, sources, detail, playerId, new Date(`${today}T12:00:00`), zone),
    [groupId, period, sources, detail, playerId, today, zone],
  )
  const served = useGroupStats(ask)
  const sessions = useSessions(groupId)
  const options = useMemo((): SourceOptions => {
    const byId = new Map(sessions.map((session) => [session.id, session]))
    return {
      sessions: served.options.sessions.map(
        ({ sessionId, startsAt }) => byId.get(sessionId) ?? { id: sessionId, startsAt },
      ),
      competitions: served.options.competitions.map(({ competitionId, name }) => ({
        id: competitionId,
        name,
      })),
      weekdays: served.options.weekdays.filter(isWeekday),
    }
  }, [served.options, sessions])
  return {
    stats: served.stats,
    allTime: served.allTime === undefined ? served.stats : { players: served.allTime },
    years: served.years,
    everPlayed: served.everPlayed,
    hasCompetitions: served.hasCompetitions,
    options,
    history: served.history,
  }
}
