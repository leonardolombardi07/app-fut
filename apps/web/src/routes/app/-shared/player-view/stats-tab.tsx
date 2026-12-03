import { playerHistory, type GroupId, type PlayerId } from '@repo/domain'
import { X } from 'lucide-react'
import { useId, useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/cn'
import { now, type GroupInsights } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { unknownValue } from '@/lib/punctuation'
import { ResultRecord } from '../result-disc'
import { MatchHistory, type HistoryFilter } from '../stats/match-history'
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
  open,
}: {
  label: string
  value: string
  detail?: ReactNode
  testId: string
  /** The games it counts, shown under the numbers; pressed again, they close. */
  open?: { expanded: boolean; controls: string; onToggle: () => void } | undefined
}) {
  const body = (
    <>
      <p className="truncate text-sm font-semibold text-text-muted">{label}</p>
      <p className="font-display text-5xl leading-none">{value}</p>
      {detail === undefined ? null : <p className="text-sm text-text-muted">{detail}</p>}
    </>
  )
  if (open === undefined) {
    return (
      <Card className="flex min-w-0 flex-col gap-1" data-testid={testId}>
        {body}
      </Card>
    )
  }
  return (
    <button
      type="button"
      aria-expanded={open.expanded}
      aria-controls={open.controls}
      data-testid={testId}
      onClick={open.onToggle}
      className={cn(
        'flex min-w-0 flex-col gap-1 rounded-2xl border bg-surface p-4 text-left hover:border-text-muted hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action',
        open.expanded ? 'border-action' : 'border-border',
      )}
    >
      {body}
    </button>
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
  const { stats, input, hasCompetitions, options } = view
  const row = stats.players.get(playerId)
  const gamesId = useId()
  /* Which number's games are open under the numbers: one at a time. */
  const [opened, setOpened] = useState<{ id: string; label: string; filter: HistoryFilter }>()
  const history = useMemo(
    () => (opened === undefined ? [] : playerHistory(input, row)),
    [opened, input, row],
  )
  /** A number with games behind it opens them; the same one again closes them. */
  function openOf(id: string, label: string, filter: HistoryFilter) {
    if (row === undefined || row.games === 0) return undefined
    return {
      expanded: opened?.id === id,
      controls: gamesId,
      onToggle: () => {
        setOpened(opened?.id === id ? undefined : { id, label, filter })
      },
    }
  }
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
  function metricTile(id: MetricId, detail?: ReactNode, filter: HistoryFilter = 'all') {
    const metric = metrics[id]
    const label = intl.formatMessage({ id: metric.label })
    return (
      <Tile
        testId={`stat-${id}`}
        label={label}
        value={row === undefined ? unknownValue : formatValue(metric, metric.value(row))}
        detail={detail}
        open={openOf(id, label, filter)}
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
          open={openOf('stat-games', intl.formatMessage({ id: 'profile.stats.games' }), 'all')}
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
          open={openOf('stat-win-rate', intl.formatMessage({ id: 'profile.stats.winRate' }), 'won')}
          value={games === 0 ? unknownValue : format.percent(((row?.won ?? 0) / games) * 100)}
        />
        <Tile
          testId="stat-goals"
          label={intl.formatMessage({ id: 'profile.stats.goals' })}
          open={openOf('stat-goals', intl.formatMessage({ id: 'profile.stats.goals' }), 'scored')}
          value={intl.formatNumber(row?.goals ?? 0)}
          detail={perGame(row?.goalsInGames ?? 0)}
        />
        <Tile
          testId="stat-assists"
          label={intl.formatMessage({ id: 'compare.record.assists' })}
          open={openOf('stat-assists', intl.formatMessage({ id: 'compare.record.assists' }), 'all')}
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
        {metricTile('minutesPerGoal', undefined, 'scored')}
        {metricTile('minutesPerAssist')}
        {metricTile('minutesPerContribution')}
        {metricTile('hatTricks', undefined, 'scored')}
        {/* Best player is a pelada's poll: a championship has none to win. */}
        {!withSessions ? null : (
          <Tile
            testId="stat-best-player"
            label={intl.formatMessage({ id: 'profile.stats.bestPlayer' })}
            open={openOf(
              'stat-best-player',
              intl.formatMessage({ id: 'profile.stats.bestPlayer' }),
              'all',
            )}
            value={intl.formatNumber(row?.crowns ?? 0)}
          />
        )}
      </div>
      {opened === undefined ? null : (
        <Card
          id={gamesId}
          className="@container flex flex-col gap-3"
          data-testid="profile-stats-games"
        >
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-lg font-semibold">
              <FormattedMessage id="profile.stats.gamesOf" values={{ label: opened.label }} />
            </h3>
            <IconButton
              label={intl.formatMessage({ id: 'common.close' })}
              data-testid="profile-stats-games-close"
              onClick={() => {
                setOpened(undefined)
              }}
            >
              <X aria-hidden="true" className="size-4" />
            </IconButton>
          </div>
          <MatchHistory key={opened.id} days={history} initialFilter={opened.filter} />
        </Card>
      )}
      <PlayerDays stats={stats} playerId={playerId} range={range} />
    </div>
  )
}
