import {
  displayName,
  sharedPlaces,
  type GroupStats,
  type ComboStats,
  type Player,
  type PlayerId,
  type PlayerStats,
} from '@repo/domain'
import { ChevronRight, Trophy } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { cn } from '@/lib/cn'
import { metrics, rank, type MetricId, type Ranked } from './metrics'
import { type OpenRanking } from './ranking-panel'
import { useMetricFormat } from './metric-format'
import { PointsHelp } from './points'
import { PlayerAvatar } from '../player-avatar'
import { PlayerLink } from '../player-peek'
import { ResultRecord } from '../result-disc'
import { daysSample, type Sample } from './sample'

/** The boards, in the order they are shown: the headline numbers first. */
const boards: readonly MetricId[] = [
  'goals',
  'assists',
  'contributions',
  'days',
  'won',
  'pointsRate',
  'winRate',
  'crowns',
  'points',
  'goalDifference',
  'goalsPerGame',
  'minutes',
  'minutesPerGoal',
  'minutesPerContribution',
  'hatTricks',
  'bestRun',
  'cleanSheets',
  'concededPerGame',
  'bestGoals',
]

/** Rows a board lists before it is cut. */
const shownRows = 5

const medals = ['text-medal-gold', 'text-medal-silver', 'text-medal-bronze'] as const

function Place({ place }: { place: number }) {
  const medal = medals[place - 1]
  return (
    <span className="flex w-7 shrink-0 justify-center font-semibold text-text-muted tabular-nums">
      {medal === undefined ? (
        place
      ) : (
        <>
          <Trophy aria-hidden="true" className={cn('size-5', medal)} />
          <span className="sr-only">{place}</span>
        </>
      )}
    </span>
  )
}

/** One line of a board: the whole line opens the player's statistics. */
function Line({
  place,
  player,
  value,
  mine,
  detail,
}: {
  place: number
  player: Player
  value: string
  mine: boolean
  detail?: ReactNode
}) {
  const intl = useIntl()
  return (
    <li>
      <PlayerLink
        playerId={player.id}
        tab="estatisticas"
        className={cn(
          'flex min-h-12 items-center gap-3 rounded-lg px-2 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action',
          mine && 'bg-surface-muted',
        )}
      >
        <Place place={place} />
        <PlayerAvatar player={player} size="sm" zoomable={false} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{displayName(player)}</span>
          {mine ? (
            <span className="block text-xs text-text-muted">
              {intl.formatMessage({ id: 'stats.board.you' })}
            </span>
          ) : null}
          {detail}
        </span>
        <span className="font-display text-2xl leading-none tabular-nums">{value}</span>
      </PlayerLink>
    </li>
  )
}

function Board({
  metricId,
  entries,
  players,
  viewerId,
  sample,
  onOpenRanking,
}: {
  metricId: MetricId
  entries: readonly Ranked[]
  players: ReadonlyMap<PlayerId, Player>
  viewerId: PlayerId
  sample: Sample
  onOpenRanking: (ranking: OpenRanking) => void
}) {
  const intl = useIntl()
  const formatValue = useMetricFormat()
  const metric = metrics[metricId]
  const mine = entries.find((entry) => entry.row.playerId === viewerId)
  const cut = entries.slice(0, shownRows)
  const lastCut = cut.at(-1)
  /* Tied for the last place shown, the viewer takes the last line rather than waiting below. */
  const top =
    mine !== undefined && !cut.includes(mine) && mine.place === lastCut?.place
      ? [...cut.slice(0, -1), mine]
      : cut
  const last = top.at(-1)
  /* Who shares the last place shown but did not fit. */
  const alsoTied =
    last === undefined
      ? 0
      : entries.filter((entry) => entry.place === last.place && !top.includes(entry)).length
  const mineBelow = mine !== undefined && !top.includes(mine) ? mine : undefined
  const title = intl.formatMessage({ id: metric.label })

  function line(entry: Ranked) {
    const player = players.get(entry.row.playerId)
    if (!player) return null
    return (
      <Line
        key={entry.row.playerId}
        place={entry.place}
        player={player}
        value={formatValue(metric, entry.value)}
        mine={entry.row.playerId === viewerId}
      />
    )
  }

  return (
    <Card className="flex flex-col gap-2 p-2" data-testid={`board-${metricId}`}>
      {/* The whole header opens the complete ranking beside the page. */}
      <h3>
        <button
          type="button"
          aria-haspopup="dialog"
          data-testid={`board-${metricId}-open`}
          className="flex min-h-11 w-full items-center gap-2 rounded-lg pl-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
          onClick={() => {
            onOpenRanking({ kind: 'metric', id: metricId })
          }}
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{title}</span>
            {metric.rate === true ? (
              <span className="block text-xs text-text-muted">
                <FormattedMessage id="stats.board.minGames" values={sample} />
              </span>
            ) : null}
          </span>
          <span className="sr-only">
            <FormattedMessage id="stats.board.open" />
          </span>
          <ChevronRight aria-hidden="true" className="mr-2 size-5 shrink-0 text-text-muted" />
        </button>
      </h3>
      {/* Beside the header, not in it: the header is the ranking's button. */}
      {metricId === 'points' || metricId === 'pointsRate' ? (
        <div className="-mt-2 flex">
          <PointsHelp testId={`board-${metricId}-points`} />
        </div>
      ) : null}
      <ol className="flex flex-col">{top.map(line)}</ol>
      {alsoTied > 0 ? (
        <p className="px-2 text-xs text-text-muted">
          <FormattedMessage id="stats.board.alsoTied" values={{ count: alsoTied }} />
        </p>
      ) : null}
      {mineBelow ? (
        <ol className="flex flex-col border-t border-dashed border-border pt-2">
          {line(mineBelow)}
        </ol>
      ) : null}
    </Card>
  )
}

/** The pairs that won most together; ties share a place. */
function PairsBoard({
  pairs,
  players,
  minGames,
  onOpenRanking,
}: {
  pairs: readonly ComboStats[]
  players: ReadonlyMap<PlayerId, Player>
  minGames: number
  onOpenRanking: (ranking: OpenRanking) => void
}) {
  const intl = useIntl()
  const listed = useMemo(() => {
    const kept = pairs
      .filter((pair) => pair.won > 0 && pair.games >= minGames)
      .sort((a, b) => b.won - a.won || a.games - b.games)
    const places = sharedPlaces(kept.map((pair) => pair.won))
    return kept
      .slice(0, shownRows)
      .map((pair, index) => ({ pair, place: places[index] ?? index + 1 }))
  }, [pairs, minGames])
  if (listed.length === 0) return null
  return (
    <Card className="flex flex-col gap-2 p-2" data-testid="board-pairs">
      <h3>
        <button
          type="button"
          aria-haspopup="dialog"
          data-testid="board-pairs-open"
          className="flex min-h-11 w-full items-center gap-2 rounded-lg pl-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
          onClick={() => {
            onOpenRanking({ kind: 'highlight', id: 'combo-2' })
          }}
        >
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">
              {intl.formatMessage({ id: 'stats.board.pairs' })}
            </span>
            <span className="block text-xs text-text-muted">
              <FormattedMessage id="stats.board.pairs.hint" values={{ count: minGames }} />
            </span>
          </span>
          <span className="sr-only">
            <FormattedMessage id="stats.board.open" />
          </span>
          <ChevronRight aria-hidden="true" className="mr-2 size-5 shrink-0 text-text-muted" />
        </button>
      </h3>
      <ol className="flex flex-col">
        {listed.map(({ pair, place }) => {
          const [a, b] = pair.players.map((id) => players.get(id))
          if (!a || !b) return null
          return (
            <li key={pair.players.join('|')} className="flex min-h-12 items-center gap-3 px-2">
              <Place place={place} />
              <span className="flex shrink-0 -space-x-2">
                <PlayerAvatar player={a} size="sm" className="ring-2 ring-surface" />
                <PlayerAvatar player={b} size="sm" className="ring-2 ring-surface" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">
                  <FormattedMessage
                    id="stats.board.pair"
                    values={{ a: displayName(a), b: displayName(b) }}
                  />
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-muted">
                  <FormattedMessage id="stats.highlight.games" values={{ count: pair.games }} />
                  <ResultRecord record={pair} />
                </span>
              </span>
              <span className="font-display text-2xl leading-none tabular-nums">
                {intl.formatNumber(pair.won)}
              </span>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

/**
 * The top five of every statistic the data can say, as cards. A board with
 * nobody on it is left out, and what is missing is explained below.
 */
export function Leaderboards({
  stats,
  players,
  viewerId,
  minGames,
  sample,
  onOpenRanking,
}: {
  stats: GroupStats
  players: ReadonlyMap<PlayerId, Player>
  viewerId: PlayerId
  minGames: number
  /** How the boards say the minimum; peladas by default. */
  sample?: Sample
  onOpenRanking: (ranking: OpenRanking) => void
}) {
  const intl = useIntl()
  const said = sample ?? daysSample(minGames)
  const filled = useMemo(() => {
    function nameOf(row: PlayerStats): string {
      const player = players.get(row.playerId)
      return player ? displayName(player) : ''
    }
    return boards.flatMap((id) => {
      const entries = rank(stats.players.values(), metrics[id], minGames, nameOf)
      return entries.length === 0 ? [] : [{ id, entries }]
    })
  }, [stats, players, minGames])

  if (filled.length === 0) {
    return (
      <EmptyState
        title={intl.formatMessage({ id: 'stats.board.empty' })}
        description={intl.formatMessage({ id: 'stats.board.empty.hint' })}
      />
    )
  }
  const noGames = stats.totals.matches === 0
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 @xl:grid-cols-2 @4xl:grid-cols-3 @7xl:grid-cols-4">
        {filled.map(({ id, entries }) => (
          <Board
            key={id}
            metricId={id}
            entries={entries}
            players={players}
            viewerId={viewerId}
            sample={said}
            onOpenRanking={onOpenRanking}
          />
        ))}
        <PairsBoard
          pairs={stats.combos[2]}
          players={players}
          minGames={minGames}
          onOpenRanking={onOpenRanking}
        />
      </div>
      {noGames ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="stats.board.onlyTotals" />
        </p>
      ) : null}
    </div>
  )
}
