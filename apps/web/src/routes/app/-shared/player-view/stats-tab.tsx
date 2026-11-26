import {
  pollWinner,
  sessionsWithLineups,
  type GroupId,
  type PlayerId,
  type Session,
  type SessionId,
} from '@repo/domain'
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { now, usePollsOfSessions, useSessions, type GroupInsights } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { unknownValue } from '@/lib/punctuation'
import { Section } from '../screen'

function Tile({
  label,
  value,
  detail,
  testId,
}: {
  label: string
  value: string
  detail?: ReactNode
  testId: string
}) {
  return (
    <Card className="flex min-w-0 flex-col gap-1" data-testid={testId}>
      <p className="truncate text-sm font-semibold text-text-muted">{label}</p>
      <p className="font-display text-5xl leading-none">{value}</p>
      {detail === undefined ? null : <p className="text-sm text-text-muted">{detail}</p>}
    </Card>
  )
}

/** Missed only where the day's lineups say who played; elsewhere it is unknown. */
type DayState = 'played' | 'missed' | 'unknown'

type Month = { period: string; label: string; days: { session: Session; state: DayState }[] }

/** The last twelve calendar months, oldest first, with the group's finished days in each. */
function useMonths(
  sessions: readonly Session[],
  played: ReadonlySet<SessionId>,
  known: ReadonlySet<SessionId>,
): readonly Month[] {
  const intl = useIntl()
  const format = useFormat()
  return useMemo(() => {
    const today = new Date(now())
    const months: Month[] = []
    for (let back = 11; back >= 0; back--) {
      /* The 15th is the same month in every timezone. */
      const middle = new Date(
        Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - back, 15),
      ).toISOString()
      months.push({
        period: format.period(middle),
        label: intl.formatDate(middle, { month: 'short' }),
        days: [],
      })
    }
    const byPeriod = new Map(months.map((month) => [month.period, month]))
    const finished = sessions
      .filter((session) => session.status === 'finished')
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    for (const session of finished) {
      byPeriod.get(format.period(session.startsAt))?.days.push({
        session,
        state: played.has(session.id) ? 'played' : known.has(session.id) ? 'missed' : 'unknown',
      })
    }
    return months
  }, [sessions, played, known, intl, format])
}

/* Told apart by shape as well as colour: filled, outlined, dashed. */
const dayClass: Record<DayState, string> = {
  played: 'bg-action',
  missed: 'border-2 border-text-muted',
  unknown: 'border border-dashed border-text-muted',
}

function countOf(days: readonly { state: DayState }[], state: DayState): number {
  return days.filter((day) => day.state === state).length
}

/**
 * Which of the group's days the player played, month by month. Played is read
 * from matches and tallies, never from answers: a no-show and someone who
 * never said they were coming look the same here. Missed needs the day's
 * lineups; a day logged only as a total or by scorers says nothing about the
 * rest, so it is shown apart and left out of the count.
 */
function Calendar({ months }: { months: readonly Month[] }) {
  const intl = useIntl()
  const format = useFormat()
  const days = months.flatMap((month) => month.days)
  const played = countOf(days, 'played')
  /* A day nobody logged lineups for is neither played nor missed. */
  const total = played + countOf(days, 'missed')
  const unknown = countOf(days, 'unknown')
  return (
    <Card className="flex flex-col gap-3" data-testid="profile-calendar">
      <h3 className="text-lg font-semibold">
        {days.length === 0 ? (
          <FormattedMessage id="profile.calendar.empty" />
        ) : (
          <FormattedMessage id="profile.calendar.title" values={{ played, total }} />
        )}
      </h3>
      <ol className="grid grid-cols-4 gap-x-2 gap-y-3 @xl:grid-cols-6 @4xl:grid-cols-12">
        {months.map((month) => {
          const monthPlayed = countOf(month.days, 'played')
          const monthTotal = monthPlayed + countOf(month.days, 'missed')
          return (
            <li key={month.period} className="flex min-w-0 flex-col gap-1">
              <span className="sr-only">
                {intl.formatMessage(
                  { id: 'profile.calendar.month' },
                  { month: month.label, played: monthPlayed, total: monthTotal },
                )}
              </span>
              <span aria-hidden="true" className="text-xs font-semibold text-text-muted uppercase">
                {month.label}
              </span>
              <span aria-hidden="true" className="flex min-h-4 flex-wrap gap-1">
                {month.days.map(({ session, state }) => (
                  <span
                    key={session.id}
                    title={format.shortDay(session.startsAt)}
                    data-day={state}
                    className={cn('size-4 rounded-sm', dayClass[state])}
                  />
                ))}
              </span>
            </li>
          )
        })}
      </ol>
      <p aria-hidden="true" className="flex flex-wrap items-center gap-4 text-sm text-text-muted">
        <span className="flex items-center gap-1.5">
          <span className={cn('size-3 rounded-sm', dayClass.played)} />
          <FormattedMessage id="profile.calendar.played" />
        </span>
        <span className="flex items-center gap-1.5">
          <span className={cn('size-3 rounded-sm', dayClass.missed)} />
          <FormattedMessage id="profile.calendar.missed" />
        </span>
        {unknown === 0 ? null : (
          <span className="flex items-center gap-1.5">
            <span className={cn('size-3 rounded-sm', dayClass.unknown)} />
            <FormattedMessage id="profile.calendar.unknown" />
          </span>
        )}
      </p>
      <p className="text-sm text-text-muted">
        <FormattedMessage id="profile.calendar.hint" />
      </p>
    </Card>
  )
}

const noSessions: ReadonlySet<SessionId> = new Set()

/** What the player did in the group: totals, rates and the days they played. */
export function StatsTab({
  playerId,
  groupId,
  insights,
}: {
  playerId: PlayerId
  groupId: GroupId
  insights: GroupInsights
}) {
  const intl = useIntl()
  const format = useFormat()
  const sessions = useSessions(groupId)
  const finishedIds = useMemo(() => [...insights.history.finished], [insights.history.finished])
  const polls = usePollsOfSessions(finishedIds)
  const record = insights.records.get(playerId)
  const { matches, eventsByMatch } = insights.history
  const known = useMemo(() => sessionsWithLineups(matches, eventsByMatch), [matches, eventsByMatch])
  const months = useMonths(sessions, record?.sessionIds ?? noSessions, known)

  const crowns = polls.filter(
    (poll) => poll.kind === 'bestPlayer' && pollWinner(poll) === playerId,
  ).length
  const games = record?.games ?? 0
  /* With no game there is no rate: a dash, never 0%. */
  function perGame(count: number): ReactNode {
    return games === 0 ? undefined : (
      <FormattedMessage
        id="profile.stats.perGame"
        values={{ value: format.average(count / games) }}
      />
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div
        className="grid grid-cols-2 gap-3 @2xl:grid-cols-3 @5xl:grid-cols-6"
        data-testid="profile-stats-tiles"
      >
        <Tile
          testId="stat-games"
          label={intl.formatMessage({ id: 'profile.stats.games' })}
          value={intl.formatNumber(games)}
          detail={
            games === 0 ? undefined : (
              <FormattedMessage
                id="profile.stats.results"
                values={{
                  won: record?.won ?? 0,
                  drawn: record?.drawn ?? 0,
                  lost: record?.lost ?? 0,
                }}
              />
            )
          }
        />
        <Tile
          testId="stat-win-rate"
          label={intl.formatMessage({ id: 'profile.stats.winRate' })}
          value={games === 0 ? unknownValue : format.percent(((record?.won ?? 0) / games) * 100)}
        />
        <Tile
          testId="stat-goals"
          label={intl.formatMessage({ id: 'profile.stats.goals' })}
          value={intl.formatNumber(record?.goals ?? 0)}
          detail={perGame(record?.goals ?? 0)}
        />
        <Tile
          testId="stat-assists"
          label={intl.formatMessage({ id: 'compare.record.assists' })}
          value={intl.formatNumber(record?.assists ?? 0)}
          detail={perGame(record?.assists ?? 0)}
        />
        <Tile
          testId="stat-sessions"
          label={intl.formatMessage({ id: 'profile.stats.sessions' })}
          value={intl.formatNumber(record?.sessions ?? 0)}
        />
        <Tile
          testId="stat-best-player"
          label={intl.formatMessage({ id: 'profile.stats.bestPlayer' })}
          value={intl.formatNumber(crowns)}
        />
      </div>
      <Section title={intl.formatMessage({ id: 'profile.stats.sessions' })}>
        <Calendar months={months} />
      </Section>
    </div>
  )
}
