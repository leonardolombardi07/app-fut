import { groupStats, type GroupId, type GroupStats, type Session } from '@repo/domain'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import { now, usePollsOfSessions, useSessions, type GroupInsights } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { unknownValue } from '@/lib/punctuation'
import { type Metric } from './metrics'
import { within, type Period } from './period'

export type StatsView = {
  stats: GroupStats
  /** The whole history, whatever the period: what a running total counts from. */
  allTime: GroupStats
  /** Years with a finished day, newest first: the period chips. */
  years: readonly number[]
  /** Whether the group has any finished day at all, in any period. */
  everPlayed: boolean
}

/**
 * The group's statistics over a period. Reads the history the screen's
 * insights already hold, so nothing is queried twice; only the polls are new.
 */
export function useStats(groupId: GroupId, insights: GroupInsights, period: Period): StatsView {
  const sessions = useSessions(groupId)
  const finishedIds = useMemo(() => [...insights.history.finished], [insights.history.finished])
  const polls = usePollsOfSessions(finishedIds)
  const { matches, eventsByMatch, tallies, attendances } = insights.history
  const finished = useMemo(
    () => sessions.filter((session) => session.status === 'finished'),
    [sessions],
  )
  const years = useMemo(
    () =>
      [...new Set(finished.map((session) => new Date(session.startsAt).getFullYear()))].sort(
        (a, b) => b - a,
      ),
    [finished],
  )
  const stats = useMemo(() => {
    const today = new Date(now())
    const inPeriod: Session[] = finished.filter((session) =>
      within(period, session.startsAt, today),
    )
    return groupStats({
      sessions: inPeriod,
      matches,
      eventsByMatch,
      tallies,
      attendances,
      polls,
    })
  }, [finished, period, matches, eventsByMatch, tallies, attendances, polls])
  const allTime = useMemo(
    () =>
      period.kind === 'all'
        ? stats
        : groupStats({ sessions: finished, matches, eventsByMatch, tallies, attendances, polls }),
    [period.kind, stats, finished, matches, eventsByMatch, tallies, attendances, polls],
  )
  return { stats, allTime, years, everPlayed: finished.length > 0 }
}

/** Writes a metric's value; `null` is a dash. */
export function useMetricFormat(): (
  metric: Pick<Metric, 'format'>,
  value: number | null,
) => string {
  const intl = useIntl()
  const format = useFormat()
  return useMemo(
    () => (metric, value) => {
      if (value === null) return unknownValue
      switch (metric.format) {
        case 'count':
          return intl.formatNumber(value)
        case 'rate':
          return intl.formatNumber(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        case 'percent':
          return format.percent(value)
        case 'signed':
          return intl.formatNumber(value, { signDisplay: 'exceptZero' })
      }
    },
    [intl, format],
  )
}
