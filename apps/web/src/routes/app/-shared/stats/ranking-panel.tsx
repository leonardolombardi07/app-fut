import { type Player, type PlayerId } from '@repo/domain'
import { Search, Table2, Trophy, X } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { usePlayers } from '@/lib/data'
import { needlesOf } from '@/lib/search'
import { PlayerLink } from '../player-peek'
import { ResultRecord } from '../result-disc'
import { Faces } from './faces'
import { SideView } from '../side-view'
import { type MetricId } from './metrics'
import { type Board, type RankRow } from './use-boards'
import { useVirtualList } from '../virtual-list'

/** Which ranking is open beside the page: a statistic's, or a highlight's. */
export type OpenRanking =
  | { kind: 'metric'; id: MetricId }
  /* `mine`: opened from the viewer's own card, so their lines come first. */
  | { kind: 'highlight'; id: string; mine?: boolean }

/** A line's usual height in pixels, before it is measured. A group can have thousands of quartets. */
const lineHeight = 64

const medals = ['text-medal-gold', 'text-medal-silver', 'text-medal-bronze'] as const

function Line({
  row,
  mine,
  players,
}: {
  row: RankRow
  mine: boolean
  players: ReadonlyMap<PlayerId, Player>
}) {
  const intl = useIntl()
  const medal = medals[row.place - 1]
  return (
    <li
      className={cn(
        'flex min-h-14 items-center gap-3 rounded-lg px-2 py-2',
        mine && 'bg-surface-muted',
      )}
    >
      <span className="flex w-8 shrink-0 justify-center font-semibold text-text-muted tabular-nums">
        {medal === undefined ? (
          row.place
        ) : (
          <>
            <Trophy aria-hidden="true" className={cn('size-5', medal)} />
            <span className="sr-only">{row.place}</span>
          </>
        )}
      </span>
      <Faces ids={row.playerIds} players={players} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold break-words">
          {intl.formatList(
            /* Each name opens its player: the ids are in the names' order. */
            row.names.map((name, index) => {
              const playerId = row.playerIds[index]
              return playerId === undefined ? (
                name
              ) : (
                <PlayerLink
                  key={playerId}
                  playerId={playerId}
                  tab="estatisticas"
                  className="underline-offset-4 hover:underline"
                >
                  {name}
                </PlayerLink>
              )
            }),
            { type: 'conjunction' },
          )}
        </span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-text-muted">
          {/* With two faces or more, the viewer's own is right there: the word would repeat it. */}
          {mine && row.playerIds.length === 1 ? (
            <span className="font-semibold text-text">
              <FormattedMessage id="stats.board.you" />
            </span>
          ) : null}
          {row.detail === '' ? null : <span>{row.detail}</span>}
          {row.record === undefined ? null : <ResultRecord record={row.record} />}
        </span>
      </span>
      <span className="shrink-0 font-display text-2xl leading-none tabular-nums">{row.value}</span>
    </li>
  )
}

/** The lines near the screen, in the panel's own scroll. */
function Lines({
  rows,
  viewerId,
  players,
}: {
  rows: readonly RankRow[]
  viewerId: PlayerId
  players: ReadonlyMap<PlayerId, Player>
}) {
  const { ref, start, end } = useVirtualList({ count: rows.length, estimate: lineHeight })
  const lines = useMemo(
    () =>
      rows
        .slice(start, end)
        .map((row) => (
          <Line key={row.key} row={row} mine={row.playerIds.includes(viewerId)} players={players} />
        )),
    [rows, start, end, viewerId, players],
  )
  return (
    <ol ref={ref} className="flex flex-col">
      {lines}
    </ol>
  )
}

/**
 * A whole ranking: everyone, shared places, the viewer's own lines marked.
 * The filter finds the groups and rivalries a player is in, so "my best
 * partners" is a name away.
 */
function Ranking({
  board,
  viewerId,
  mine = false,
  focusName,
}: {
  board: Board
  viewerId: PlayerId
  mine?: boolean
  focusName: string | undefined
}) {
  /* Read here, not passed in: the panel is one at a time, and its callers stay as they were. */
  const players = usePlayers()
  const intl = useIntl()
  const searchId = useId()
  const [query, setQuery] = useState('')
  const [mineOnly, setMineOnly] = useState(mine)
  const rows = useMemo(() => {
    const needles = needlesOf(query)
    return board.rows.filter(
      (row) =>
        (!mineOnly || row.playerIds.includes(viewerId)) &&
        needles.every((needle) => row.haystack.includes(needle)),
    )
  }, [board.rows, query, mineOnly, viewerId])
  const hasMine = board.rows.some((row) => row.playerIds.includes(viewerId))
  const clearLabel = intl.formatMessage({ id: 'stats.table.search.clear' })

  return (
    <div className="flex flex-col gap-3 pb-4" data-testid={`ranking-${board.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <label htmlFor={searchId} className="sr-only">
            {intl.formatMessage({ id: 'stats.ranking.search' })}
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted"
          />
          <input
            id={searchId}
            type="text"
            role="searchbox"
            enterKeyHint="search"
            autoComplete="off"
            value={query}
            placeholder={intl.formatMessage({ id: 'stats.ranking.search' })}
            className="min-h-11 w-full rounded-full border border-border bg-surface pr-10 pl-9 text-base text-text placeholder:text-text-muted md:text-sm"
            onChange={(event) => {
              setQuery(event.target.value)
            }}
          />
          {query === '' ? null : (
            <Tooltip label={clearLabel}>
              <button
                type="button"
                aria-label={clearLabel}
                className="absolute top-1/2 right-0.5 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-text-muted hover:bg-surface-muted"
                onClick={() => {
                  setQuery('')
                }}
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </Tooltip>
          )}
        </div>
        {hasMine ? (
          <button
            type="button"
            aria-pressed={mineOnly}
            data-testid="ranking-mine"
            className={cn(
              'inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold',
              mineOnly
                ? 'border-action bg-action text-on-action'
                : 'border-border text-text hover:bg-surface-muted',
            )}
            onClick={() => {
              setMineOnly(!mineOnly)
            }}
          >
            {focusName === undefined ? (
              <FormattedMessage id="stats.ranking.mine" />
            ) : (
              <FormattedMessage id="stats.ranking.of" values={{ name: focusName }} />
            )}
          </button>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <EmptyState title={intl.formatMessage({ id: 'stats.ranking.empty' })} />
      ) : (
        <Lines rows={rows} viewerId={viewerId} players={players} />
      )}
    </div>
  )
}

/**
 * The complete ranking beside the page, in a column the reader can widen; on
 * a phone it comes up as a sheet. A statistic's ranking also leads to the
 * table sorted by it.
 */
export function RankingPanel({
  board,
  viewerId,
  periodLabel,
  onClose,
  onOpenTable,
  mine = false,
  focusName,
}: {
  board: Board
  /** Whose lines are marked: the viewer's, or the player the Você tab shows. */
  viewerId: PlayerId
  /** That player's name when it is not the viewer, so the filter says whose lines it keeps. */
  focusName?: string | undefined
  periodLabel: string
  onClose: () => void
  /** Opened from the viewer's own card: only their lines at first. */
  mine?: boolean
  /** Only for a statistic: the same order with every other column beside it. */
  onOpenTable?: () => void
}) {
  const intl = useIntl()
  const tableLabel = intl.formatMessage({ id: 'stats.ranking.table' })
  return (
    <SideView
      onClose={onClose}
      title={intl.formatMessage({ id: board.title })}
      kicker={periodLabel}
      {...(onOpenTable === undefined
        ? {}
        : {
            actions: (
              <IconButton label={tableLabel} data-testid="ranking-open-table" onClick={onOpenTable}>
                <Table2 aria-hidden="true" className="size-4" />
              </IconButton>
            ),
          })}
      testId="ranking-panel"
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-text-muted">{board.rule}</p>
        <Ranking
          key={`${board.id}:${String(mine)}`}
          board={board}
          viewerId={viewerId}
          mine={mine}
          focusName={focusName}
        />
      </div>
    </SideView>
  )
}
