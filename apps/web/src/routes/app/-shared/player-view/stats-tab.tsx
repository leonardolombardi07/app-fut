import { type GroupId, type PlayerId } from '@repo/domain'
import { useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { now, type GroupInsights } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { unknownValue } from '@/lib/punctuation'
import { ResultRecord } from '../result-disc'
import { useMetricFormat } from '../stats/metric-format'
import { metrics, type MetricId } from '../stats/metrics'
import { rangeOf } from '../stats/period'
import { PlayerDays } from '../stats/player-days'
import { allSources, type Sources } from '../stats/scope'
import { StatsFilters } from '../stats/stats-filters'
import { useStats, type StatsView } from '../stats/use-stats'
import { wholeHistory } from './player-games'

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

/** What the tab reads: the whole history, narrowed by its filters. */
type View = Omit<StatsView, 'allTime'>

/**
 * What the player did in the group: totals, rates and the days they played.
 * Peladas and the group's championships both count, narrowed by the same
 * filters as the group's statistics: which peladas, championships and weekdays.
 * Unfiltered it reads the profile's own projection (`whole`), so opening the
 * tab computes nothing again; only a filter projects anew.
 */
export function StatsTab({
  playerId,
  groupId,
  insights,
  whole,
}: {
  playerId: PlayerId
  groupId: GroupId
  insights: GroupInsights
  /** The player's whole history in the group, as the profile computed it. */
  whole: View
}) {
  const [sources, setSources] = useState<Sources>(allSources)
  return sources === allSources ? (
    <Body playerId={playerId} view={whole} sources={sources} onSourcesChange={setSources} />
  ) : (
    <Filtered
      playerId={playerId}
      groupId={groupId}
      insights={insights}
      sources={sources}
      onSourcesChange={setSources}
    />
  )
}

/** The tab with some peladas, championships or weekdays left out. */
function Filtered({
  playerId,
  groupId,
  insights,
  sources,
  onSourcesChange,
}: {
  playerId: PlayerId
  groupId: GroupId
  insights: GroupInsights
  sources: Sources
  onSourcesChange: (sources: Sources) => void
}) {
  const view = useStats(groupId, insights, wholeHistory, sources, 'players')
  return (
    <Body playerId={playerId} view={view} sources={sources} onSourcesChange={onSourcesChange} />
  )
}

function Body({
  playerId,
  view,
  sources,
  onSourcesChange,
}: {
  playerId: PlayerId
  view: View
  sources: Sources
  onSourcesChange: (sources: Sources) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const formatValue = useMetricFormat()
  const setSources = onSourcesChange
  const { stats, hasCompetitions, options } = view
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
  /* Whether championships are counted at all, for the tiles that only one of them has. */
  const withSessions = sources.sessions.kind !== 'none'
  const withCompetitions = hasCompetitions && sources.competitions.kind !== 'none'

  return (
    <div className="flex flex-col gap-6">
      <StatsFilters
        sources={{ value: sources, options, onChange: setSources }}
        onClear={() => {
          setSources(allSources)
        }}
      />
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
              <ResultRecord
                record={{ won: row?.won ?? 0, drawn: row?.drawn ?? 0, lost: row?.lost ?? 0 }}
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
        {withSessions ? metricTile('sessions') : null}
        {withCompetitions ? metricTile('competitions') : null}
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
        {!withSessions ? null : (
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
