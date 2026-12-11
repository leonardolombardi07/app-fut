import { playerHistory, type GroupId, type PlayerId } from '@repo/domain'
import { useMemo, useState, type MouseEvent, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { now, type GroupInsights } from '@/lib/data'
import { calendarDateIn, useClockZone } from '@/lib/local-time'
import { useFormat } from '@/lib/format'
import { ResultRecord } from '../result-disc'
import { useOpenSide } from '../player-peek'
import { useBackToPlayer } from '../stats/back-to-player'
import { GamesPanel } from '../stats/games-panel'
import { type HistoryFilter } from '../stats/match-history'
import { metrics, type MetricId } from '../stats/metrics'
import { MetricGroups } from '../stats/metric-groups'
import { rangeOf } from '../stats/period'
import { PlayerDays } from '../stats/player-days'
import { allSources, type Sources } from '../stats/scope'
import { StatsFilters } from '../stats/stats-filters'
import { useStats, type StatsView } from '../stats/use-stats'
import { wholeHistory } from './player-games'

/** The games a number counts, opened from it. */
const historyFilter: Partial<Record<MetricId, HistoryFilter>> = {
  won: 'won',
  winRate: 'won',
  goals: 'scored',
  goalsPerGame: 'scored',
  minutesPerGoal: 'scored',
  hatTricks: 'scored',
  assists: 'assisted',
  assistsPerGame: 'assisted',
  minutesPerAssist: 'assisted',
}

type View = Omit<StatsView, 'allTime'>

/**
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
  const setSources = onSourcesChange
  const { stats, input, hasCompetitions, options } = view
  const row = stats.players.get(playerId)
  const openSide = useOpenSide()
  const backFrom = useBackToPlayer(playerId)
  /* From the player's panel the games take its place, with the way back to the player. */
  function openOf(id: string, label: string, filter: HistoryFilter) {
    if (openSide === undefined || row === undefined || row.games === 0) return undefined
    const counted = row
    return (event: MouseEvent) => {
      const back = backFrom(event)
      openSide(`player-games-${playerId}-${id}`, (close) => (
        <GamesPanel
          title={label}
          days={playerHistory(input, counted)}
          filter={filter}
          back={back}
          onClose={close}
        />
      ))
    }
  }
  const timeZone = useClockZone()
  const firstDay = stats.days.find((day) => day.startsAt !== null)?.startsAt ?? undefined
  const range = useMemo(
    () =>
      rangeOf(
        wholeHistory,
        calendarDateIn(now(), timeZone),
        firstDay === undefined ? undefined : calendarDateIn(firstDay, timeZone),
      ),
    [firstDay, timeZone],
  )

  const timed = row?.timedGames ?? 0
  /* Whether peladas and championships are counted at all, for the numbers only one of them has. */
  const withSessions = sources.sessions.kind !== 'none'
  const withCompetitions = hasCompetitions && sources.competitions.kind !== 'none'
  /*
   * Left out only where the filters make it nothing by construction: no
   * peladas counted, or no championship. Best player is a pelada's poll, so a
   * championship has none to win.
   */
  function shows(id: MetricId): boolean {
    if (id === 'sessions' || id === 'crowns') return withSessions
    if (id === 'competitions') return withCompetitions
    return true
  }
  function noteOf(id: MetricId): ReactNode {
    if (row === undefined) return undefined
    if (id === 'games' && row.games > 0) return <ResultRecord record={row} />
    if (id === 'minutes') {
      return timed === 0 ? (
        <FormattedMessage id="profile.stats.untimed" />
      ) : (
        <FormattedMessage
          id="profile.stats.minutes.detail"
          values={{ value: format.duration(row.minutes / timed), count: timed }}
        />
      )
    }
    return undefined
  }

  return (
    <div className="flex flex-col gap-6">
      <StatsFilters
        sources={{ value: sources, options, onChange: setSources }}
        onClear={() => {
          setSources(allSources)
        }}
      />
      <MetricGroups
        view="profile"
        row={row}
        shows={shows}
        noteOf={noteOf}
        openerOf={(id) =>
          openOf(id, intl.formatMessage({ id: metrics[id].label }), historyFilter[id] ?? 'all')
        }
        testId="profile-stats-tiles"
      />
      <PlayerDays stats={stats} playerId={playerId} range={range} backFrom={backFrom} />
    </div>
  )
}
