import {
  fullName,
  displayName,
  playedPositions,
  Position,
  type Membership,
  type Player,
  type PlayerId,
  type PlayerStats,
} from '@repo/domain'
import { useTable, type SortingState } from '@tanstack/react-table'
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { cn } from '@/lib/cn'
import { normalize } from '@/lib/search'
import { Pager, usePages } from '../../data-table/pages'
import { TablePane } from '../../data-table/table-pane'
import { SpacerRow, useVirtualRows } from '../../data-table/virtual-rows'
import { sectionOf } from '../../roster-section'
import { standings as allStandings } from '../../skill/attribute-table/filters'
import { metricIds, metrics, qualifies, type MetricId } from '../metrics'
import { useMetricScope } from '../metric-scope'
import { columns, features, playerSearch, type TableMeta, type TableRow } from './columns'
import { daysSample, type Sample } from '../sample'
import { ColumnsSheet } from './columns-sheet'
import { FilterSheet, type Counts } from './filter-sheet'
import { SortMenu, StatsList } from './list'
import {
  bestFirst,
  columnFiltersOf,
  filterCount,
  metricOf,
  noFilters,
  prunedSorting,
  visibilityOf,
  type Filters,
  type HideableColumnId,
  type MetricRange,
  type Standing,
} from './filters'
import { Toolbar } from './toolbar'

function phone(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(width < 48rem)').matches
}

/**
 * Long lists come in pages, and only the rows of a page near the window are
 * drawn. The list and the table are the same table's rows.
 */
export function StatsTable({
  stats,
  players,
  memberships,
  minGames,
  sample,
  initialSort,
  onOpenPlayer,
  openId,
  fullscreen,
  onFullscreenChange,
  view = 'tabela',
  lead,
}: {
  stats: ReadonlyMap<PlayerId, PlayerStats>
  players: ReadonlyMap<PlayerId, Player>
  /** Someone who played without being in the group is `outside`. */
  memberships: readonly Membership[]
  minGames: number
  /** How the hint says the minimum; peladas by default. */
  sample?: Sample
  initialSort: MetricId
  onOpenPlayer: (playerId: PlayerId) => void
  openId: PlayerId | undefined
  /** Kept by the screen, so a player opened from here opens over it, not behind it. */
  fullscreen: boolean
  onFullscreenChange: (fullscreen: boolean) => void
  /** `auto` before the screen measured itself: both are drawn and its width shows one. */
  view?: 'lista' | 'tabela' | 'auto'
  /** The switch between the views, at the left of either one's header. */
  lead?: ReactNode
}) {
  const intl = useIntl()
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<Filters>(noFilters)
  const [hidden, setHidden] = useState<ReadonlySet<HideableColumnId>>(() => new Set())
  const [sorting, setSorting] = useState<SortingState>(() => bestFirst(initialSort))
  const [sheet, setSheet] = useState<'filters' | 'columns'>()

  function changeHidden(next: ReadonlySet<HideableColumnId>): void {
    setHidden(next)
    setSorting((current) => prunedSorting(current, next))
  }

  const standingOf = useMemo(() => {
    const byPlayer = new Map<PlayerId, Standing>()
    for (const membership of memberships) {
      byPlayer.set(membership.playerId, sectionOf(membership))
    }
    return byPlayer
  }, [memberships])

  const data = useMemo(
    () =>
      [...stats.values()].flatMap((row): TableRow[] => {
        const player = players.get(row.playerId)
        if (!player) return []
        const values = new Map<MetricId, number | null>()
        const ranked = new Set<MetricId>()
        for (const id of metricIds) {
          values.set(id, metrics[id].value(row))
          if (qualifies(metrics[id], row, minGames)) ranked.add(id)
        }
        return [
          {
            player,
            stats: row,
            name: displayName(player),
            haystack: normalize(`${fullName(player)} ${player.nickname ?? ''}`),
            standing: standingOf.get(player.id) ?? 'outside',
            values,
            ranked,
          },
        ]
      }),
    [stats, players, minGames, standingOf],
  )
  const present = useMemo(() => {
    const standing = new Set(data.map((row) => row.standing))
    const position = new Set(data.flatMap((row) => playedPositions(row.player)))
    return {
      standings: allStandings.filter((value) => standing.has(value)),
      positions: Position.options.filter((value) => position.has(value)),
    }
  }, [data])
  /*
   * Where a new range starts: the better half of what is in the table, so it
   * shows its effect at once. Bounds are of ranked values, as the filter is.
   */
  const bounds = useMemo(() => {
    const found = new Map<MetricId, MetricRange>()
    for (const row of data) {
      for (const id of row.ranked) {
        const value = row.values.get(id)
        if (value === undefined || value === null) continue
        const known = found.get(id)
        found.set(
          id,
          known === undefined
            ? { min: value, max: value }
            : { min: Math.min(known.min, value), max: Math.max(known.max, value) },
        )
      }
    }
    return found
  }, [data])
  function newRange(id: MetricId): MetricRange {
    const found = bounds.get(id) ?? { min: 0, max: 0 }
    /* Two decimals to type over, outward, so the ends of the table stay inside. */
    const min = Math.floor(found.min * 100) / 100
    const max = Math.ceil(found.max * 100) / 100
    const metric = metrics[id]
    const middle = metric.format === 'count' ? Math.round((min + max) / 2) : (min + max) / 2
    const half = Math.round(middle * 100) / 100
    return metric.lowerIsBetter === true ? { min, max: half } : { min: half, max }
  }

  const columnFilters = useMemo(() => columnFiltersOf(filters), [filters])
  const scope = useMetricScope()
  const columnVisibility = useMemo(() => visibilityOf(hidden, scope), [hidden, scope])

  const places = new Map<string, number>()
  const primary = sorting[0]
  const sortedMetric = primary === undefined ? undefined : metricOf(primary.id)
  const meta: TableMeta = {
    places,
    /* No gold for having the fewest cards: a podium is for achievements, best first. */
    podium:
      sortedMetric !== undefined &&
      metrics[sortedMetric].lowerIsBetter !== true &&
      primary?.desc === true,
    sortCount: sorting.length,
    openPlayer: onOpenPlayer,
    openId,
    hide: (id) => {
      changeHidden(new Set([...hidden, id]))
    },
    filter: (id) => {
      if (!filters.ranges.has(id)) {
        setFilters({ ...filters, ranges: new Map([...filters.ranges, [id, newRange(id)]]) })
      }
      setSheet('filters')
    },
  }
  const table = useTable({
    features,
    columns,
    data,
    state: { sorting, columnFilters, columnVisibility, globalFilter: query },
    onSortingChange: setSorting,
    enableSortingRemoval: false,
    columnResizeMode: 'onChange',
    /* On a phone the names take less, so more than one number fits beside them. */
    initialState: { columnSizing: phone() ? { player: 136 } : {} },
    globalFilterFn: playerSearch,
    getColumnCanGlobalFilter: (column) => column.id === 'player',
    getRowId: (row) => row.player.id,
    meta,
  })
  const rows = table.getRowModel().rows
  /* Equal values share a place; a value that cannot be ranked has none. */
  let previous: { value: unknown; place: number } | undefined
  rows.forEach((row, index) => {
    if (sortedMetric === undefined) {
      places.set(row.id, index + 1)
      return
    }
    const value = row.getValue(sortedMetric)
    if (value === undefined) return
    const place = previous?.value === value ? previous.place : index + 1
    places.set(row.id, place)
    previous = { value, place }
  })

  /*
   * Column widths are what the person drags, not design values, so they are
   * set on the elements here rather than as classes; TanStack's fast path for
   * resizing.
   */
  const tableRef = useRef<HTMLTableElement>(null)
  useLayoutEffect(() => {
    const element = tableRef.current
    if (!element) return
    element.style.width = `${String(table.getTotalSize())}px`
    for (const col of element.querySelectorAll<HTMLTableColElement>('col[data-column]')) {
      const size = table.getColumn(col.dataset.column ?? '')?.getSize()
      if (size !== undefined) col.style.width = `${String(size)}px`
    }
  })

  /*
   * On a phone most columns are off to the side: bring the one the rows are
   * ordered by into view, past the sticky names, or the order looks random.
   */
  const region = useRef<HTMLDivElement>(null)
  const sortedId = primary?.id
  useLayoutEffect(() => {
    const scroller = region.current
    if (!scroller || sortedId === undefined || sortedId === 'player') return
    const head = scroller.querySelector<HTMLElement>(`[data-column-head="${sortedId}"]`)
    const names = scroller.querySelector<HTMLElement>('[data-column-head="player"]')
    if (!head) return
    const start = head.offsetLeft - (names?.offsetWidth ?? 0)
    const end = head.offsetLeft + head.offsetWidth
    if (start < scroller.scrollLeft) scroller.scrollLeft = start
    else if (end > scroller.scrollLeft + scroller.clientWidth) {
      scroller.scrollLeft = end - scroller.clientWidth
    }
  }, [sortedId, fullscreen])

  /* Places above count the whole list; a page only cuts what is drawn. */
  const pages = usePages(rows, { resetOn: [query, filters, sorting], scroller: region })
  const virtual = useVirtualRows({ count: pages.rows.length, scroller: region, estimate: 45 })

  function facet<Value>(id: string, values: readonly Value[]): ReadonlyMap<Value, number> {
    const counts = table.getColumn(id)?.getFacetedUniqueValues()
    return new Map(values.map((value) => [value, counts?.get(value) ?? 0]))
  }
  const counts: Counts = {
    standing: facet<Standing>('standing', present.standings),
    position: facet<Position>('positions', Position.options),
  }
  const caption = intl.formatMessage({ id: 'stats.table.caption' })

  const said = sample ?? daysSample(minGames)
  const both = view === 'auto'
  function toolbar(kind: 'table' | 'list'): ReactNode {
    return (
      <div className="flex shrink-0 flex-col gap-2">
        <Toolbar
          query={query}
          onQueryChange={setQuery}
          filters={filters}
          onFiltersChange={setFilters}
          standings={present.standings}
          positions={present.positions}
          activeCount={filterCount(filters)}
          onOpenFilters={() => {
            setSheet('filters')
          }}
          onOpenColumns={() => {
            setSheet('columns')
          }}
          fullscreen={fullscreen}
          onFullscreenChange={onFullscreenChange}
          shown={rows.length}
          total={data.length}
          kind={kind}
          lead={lead}
          sort={<SortMenu sorting={sorting} onSortingChange={setSorting} />}
        />
        <p className="text-xs text-text-muted">
          <FormattedMessage id="stats.table.hint" values={said} />
        </p>
      </div>
    )
  }
  const empty =
    rows.length === 0 ? (
      <EmptyState
        title={intl.formatMessage({ id: 'attribute.table.empty' })}
        action={
          <Button
            variant="secondary"
            data-testid="stats-empty-clear"
            onClick={() => {
              setFilters(noFilters)
              setQuery('')
            }}
          >
            <FormattedMessage id="attribute.table.clear" />
          </Button>
        }
      />
    ) : null
  /* Inside the pane wherever it is drawn: in full screen they must open over it. */
  const sheets = (
    <>
      <FilterSheet
        open={sheet === 'filters'}
        onOpenChange={(open) => {
          if (!open) setSheet(undefined)
        }}
        filters={filters}
        onChange={setFilters}
        standings={present.standings}
        counts={counts}
        shown={rows.length}
        newRange={newRange}
      />
      <ColumnsSheet
        open={sheet === 'columns'}
        onOpenChange={(open) => {
          if (!open) setSheet(undefined)
        }}
        hidden={hidden}
        onChange={changeHidden}
      />
    </>
  )

  const listView: ReactNode =
    view === 'tabela' ? null : (
      <div
        className={cn('flex flex-col gap-2', both && '@3xl/views:hidden')}
        data-testid="stats-list-view"
      >
        {toolbar('list')}
        {rows.length === 0 ? null : (
          <StatsList rows={pages.rows} meta={meta} sortId={primary?.id} sample={said} />
        )}
        <Pager pages={pages} testId="stats-list" />
        {empty}
        {both ? null : sheets}
      </div>
    )
  const tableView: ReactNode =
    view === 'lista' ? null : (
      <div className={both ? 'hidden @3xl/views:contents' : 'contents'}>
        <TablePane
          fullscreen={fullscreen}
          onFullscreenChange={onFullscreenChange}
          caption={caption}
          testId="stats"
        >
          {toolbar('table')}
          {/* Focusable, so the columns off screen can be reached with the keyboard. */}
          <div
            ref={region}
            className={cn(
              'scroll-thin relative min-h-0 flex-1 overflow-auto',
              !fullscreen && '-mx-4 md:mx-0',
            )}
            role="region"
            aria-label={caption}
            tabIndex={0}
          >
            <table
              ref={tableRef}
              className="table-fixed border-collapse text-sm"
              data-testid="stats-table"
            >
              <caption className="sr-only">{caption}</caption>
              <colgroup>
                {table.getVisibleLeafColumns().map((column) => (
                  <col key={column.id} data-column={column.id} />
                ))}
              </colgroup>
              <thead>
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id} className="border-b border-border">
                    {headerGroup.headers.map((header) => {
                      const { column } = header
                      const direction = column.getIsSorted()
                      return (
                        <th
                          key={header.id}
                          scope="col"
                          data-column-head={column.id}
                          className={column.columnDef.meta?.headClass}
                          aria-sort={
                            column.getCanSort()
                              ? direction === false
                                ? 'none'
                                : direction === 'desc'
                                  ? 'descending'
                                  : 'ascending'
                              : undefined
                          }
                        >
                          <table.FlexRender header={header} />
                        </th>
                      )
                    })}
                  </tr>
                ))}
              </thead>
              <tbody>
                <SpacerRow height={virtual.before} columns={table.getVisibleLeafColumns().length} />
                {virtual.rows.map((item) => {
                  const row = pages.rows[item.index]
                  if (row === undefined) return null
                  const isOpen = openId === row.id
                  return (
                    <tr
                      key={row.id}
                      ref={virtual.measure}
                      data-index={item.index}
                      className="group border-b border-border"
                    >
                      {row.getVisibleCells().map((cell) => {
                        const cellMeta = cell.column.columnDef.meta
                        /* Every cell paints the hover and the open row: the sticky names have a background of their own. */
                        const tint = cn(
                          'group-hover:bg-surface-muted',
                          isOpen && 'bg-surface-muted',
                          cell.column.getIsSorted() !== false && 'bg-surface-muted font-semibold',
                        )
                        return cellMeta?.info.kind === 'player' ? (
                          <th
                            key={cell.id}
                            scope="row"
                            className={cn(
                              cellMeta.cellClass,
                              'group-hover:bg-surface-muted',
                              isOpen && 'bg-surface-muted',
                            )}
                          >
                            <table.FlexRender cell={cell} />
                          </th>
                        ) : (
                          <td key={cell.id} className={cn(cellMeta?.cellClass, tint)}>
                            <table.FlexRender cell={cell} />
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
                <SpacerRow height={virtual.after} columns={table.getVisibleLeafColumns().length} />
              </tbody>
            </table>
          </div>
          <Pager pages={pages} testId="stats" />
          {empty}
          {sheets}
        </TablePane>
      </div>
    )

  return (
    <>
      {listView}
      {tableView}
    </>
  )
}
