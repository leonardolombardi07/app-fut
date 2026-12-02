import { statsScopes, type GroupId, type PlayerId, type StatsScope } from '@repo/domain'
import { useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { Segmented } from '@/components/ui/segmented'
import { now, type GroupInsights } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { unknownValue } from '@/lib/punctuation'
import { useMetricFormat } from '../stats/metric-format'
import { metrics, type MetricId } from '../stats/metrics'
import { rangeOf, type Period } from '../stats/period'
import { PlayerDays } from '../stats/player-days'
import { useStats } from '../stats/use-stats'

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

/** A player's numbers in the group cover their whole history there. */
const wholeHistory: Period = { kind: 'all' }

/**
 * What the player did in the group: totals, rates and the days they played.
 * Peladas and the group's championships both count, or one of them: the same
 * scope as the group's statistics, offered once the group has championship games.
 */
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
  const formatValue = useMetricFormat()
  const [scope, setScope] = useState<StatsScope>('all')
  const { stats, hasCompetitions } = useStats(groupId, insights, wholeHistory, scope, 'players')
  const row = stats.players.get(playerId)
  const firstDay = stats.days.find((day) => day.startsAt !== null)?.startsAt ?? undefined
  const range = useMemo(
    () =>
      rangeOf(
        wholeHistory,
        new Date(now()),
        firstDay === undefined ? undefined : new Date(firstDay),
      ),
    [firstDay],
  )

  const games = row?.games ?? 0
  /* With no game there is no rate: a dash, never 0%. Per game counts only the games' goals. */
  function perGame(count: number): ReactNode {
    return games === 0 ? undefined : (
      <FormattedMessage
        id="profile.stats.perGame"
        values={{ value: format.average(count / games) }}
      />
    )
  }
  /** A tile for a statistic of the catalog, written as the table writes it. */
  function metricTile(id: MetricId, detail?: ReactNode) {
    const metric = metrics[id]
    return (
      <Tile
        testId={`stat-${id}`}
        label={intl.formatMessage({ id: metric.label })}
        value={row === undefined ? unknownValue : formatValue(metric, metric.value(row))}
        detail={detail}
      />
    )
  }
  const timed = row?.timedGames ?? 0
  const scopeLabels: Record<StatsScope, string> = {
    all: intl.formatMessage({ id: 'stats.scope.all' }),
    sessions: intl.formatMessage({ id: 'stats.scope.sessions' }),
    competitions: intl.formatMessage({ id: 'stats.scope.competitions' }),
  }

  return (
    <div className="flex flex-col gap-6">
      {hasCompetitions ? (
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
          <div className="sm:w-80" data-testid="profile-stats-scope">
            <Segmented
              label={intl.formatMessage({ id: 'stats.scope' })}
              value={scope}
              onValueChange={setScope}
              options={statsScopes.map((value) => ({ value, label: scopeLabels[value] }))}
            />
          </div>
          <p className="text-sm text-text-muted">
            <FormattedMessage id="stats.scope.hint" values={{ scope }} />
          </p>
        </div>
      ) : null}
      <div
        className="grid grid-cols-2 gap-3 @2xl:grid-cols-3 @4xl:grid-cols-4 @7xl:grid-cols-6"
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
                values={{ won: row?.won ?? 0, drawn: row?.drawn ?? 0, lost: row?.lost ?? 0 }}
              />
            )
          }
        />
        <Tile
          testId="stat-win-rate"
          label={intl.formatMessage({ id: 'profile.stats.winRate' })}
          value={games === 0 ? unknownValue : format.percent(((row?.won ?? 0) / games) * 100)}
        />
        <Tile
          testId="stat-goals"
          label={intl.formatMessage({ id: 'profile.stats.goals' })}
          value={intl.formatNumber(row?.goals ?? 0)}
          detail={perGame(row?.goalsInGames ?? 0)}
        />
        <Tile
          testId="stat-assists"
          label={intl.formatMessage({ id: 'compare.record.assists' })}
          value={intl.formatNumber(row?.assists ?? 0)}
          detail={perGame(row?.assists ?? 0)}
        />
        {scope === 'competitions' ? null : metricTile('sessions')}
        {hasCompetitions && scope !== 'sessions' ? metricTile('competitions') : null}
        {metricTile(
          'minutes',
          timed === 0 ? (
            <FormattedMessage id="profile.stats.untimed" />
          ) : (
            <FormattedMessage
              id="profile.stats.minutes.detail"
              values={{ value: format.duration((row?.minutes ?? 0) / timed), count: timed }}
            />
          ),
        )}
        {metricTile('minutesPerGoal')}
        {metricTile('minutesPerAssist')}
        {metricTile('minutesPerContribution')}
        {metricTile('hatTricks')}
        {/* Best player is a pelada's poll: a championship has none to win. */}
        {scope === 'competitions' ? null : (
          <Tile
            testId="stat-best-player"
            label={intl.formatMessage({ id: 'profile.stats.bestPlayer' })}
            value={intl.formatNumber(row?.crowns ?? 0)}
          />
        )}
      </div>
      <PlayerDays stats={stats} playerId={playerId} range={range} />
    </div>
  )
}
