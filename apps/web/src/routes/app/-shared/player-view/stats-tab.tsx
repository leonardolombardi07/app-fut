import { type GroupId, type PlayerId } from '@repo/domain'
import { useMemo, useState, type MouseEvent, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { now } from '@/lib/data'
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
 * Unfiltered it asks what the profile asked (`PlayerView`), so opening the
 * tab asks nothing new; a filter asks anew, and the numbers drawn stay until
 * its answer comes.
 */
export function StatsTab({ playerId, groupId }: { playerId: PlayerId; groupId: GroupId }) {
  const [sources, setSources] = useState<Sources>(allSources)
  const view = useStats(groupId, wholeHistory, sources, 'players', playerId)
  return <Body playerId={playerId} view={view} sources={sources} onSourcesChange={setSources} />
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
  const { stats, history, hasCompetitions, options } = view
  const row = stats.players.get(playerId)
  const openSide = useOpenSide()
  const backFrom = useBackToPlayer(playerId)
  /* From the player's panel the games take its place, with the way back to the player. */
  function openOf(id: string, label: string, filter: HistoryFilter) {
    if (openSide === undefined || row === undefined || row.games === 0 || history === undefined) {
      return undefined
    }
    const days = history
    return (event: MouseEvent) => {
      const back = backFrom(event)
      openSide(`player-games-${playerId}-${id}`, (close) => (
        <GamesPanel
          title={label}
          days={days}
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
        firstDay === undefined ? undefined : new Date(firstDay),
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
