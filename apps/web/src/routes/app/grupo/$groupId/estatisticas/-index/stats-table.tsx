import {
  displayName,
  type Player,
  type PlayerId,
  type PlayerStats,
  type PlayResult,
} from '@repo/domain'
import {
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createSortedRowModel,
  globalFilteringFeature,
  metaHelper,
  rowSortingFeature,
  sortFn_basic,
  tableFeatures,
  useTable,
  type CellContext,
  type FilterFn,
  type HeaderContext,
  type Row,
  type SortingState,
} from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'
import { ArrowDown, ArrowUp, Search, Trophy, X } from 'lucide-react'
import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { colon, unknownValue } from '@/lib/punctuation'
import { needlesOf, normalize } from '@/lib/search'
import { metricIds, metrics, qualifies, type MetricId } from './metrics'
import { useMetricFormat } from './use-stats'

type TableRow = {
  player: Player
  stats: PlayerStats
  name: string
  haystack: string
  /** Every metric's value, `null` where the data cannot say it. */
  values: ReadonlyMap<MetricId, number | null>
  /** Rates below the minimum of games are shown but not ranked. */
  ranked: ReadonlySet<MetricId>
}

type TableMeta = {
  /** Place in the current order, shared by equal values. */
  places: ReadonlyMap<string, number>
  /** Trophies only while the order is a statistic, best first. */
  podium: boolean
  minGames: number
}

const features = tableFeatures({
  columnFilteringFeature,
  rowSortingFeature,
  globalFilteringFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  tableMeta: metaHelper<TableMeta>(),
  columnMeta: metaHelper<{ metric?: MetricId }>(),
})
type Features = typeof features

const playerSearch: FilterFn<Features, TableRow> = Object.assign(
  (row: Row<Features, TableRow>, _columnId: string, needles: readonly string[]) =>
    needles.every((needle) => row.original.haystack.includes(needle)),
  { resolveFilterValue: (query: string) => needlesOf(query) },
)

const collator = new Intl.Collator('pt-BR')
const medals = ['text-medal-gold', 'text-medal-silver', 'text-medal-bronze'] as const

function PlayerCell({ row, table }: CellContext<Features, TableRow, string>) {
  const meta = table.options.meta
  const place = meta?.places.get(row.id)
  const medal = meta?.podium === true && place !== undefined ? medals[place - 1] : undefined
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="inline-flex w-6 shrink-0 justify-end text-xs text-text-muted tabular-nums">
        {medal === undefined ? (
          (place ?? unknownValue)
        ) : (
          <>
            <Trophy aria-hidden="true" className={cn('size-4', medal)} />
            <span className="sr-only">{place}</span>
          </>
        )}
      </span>
      <Link
        to="/app/jogador/$playerId"
        params={{ playerId: row.original.player.id }}
        search={{ aba: 'estatisticas' }}
        className="min-w-0 flex-1 truncate font-semibold underline-offset-4 hover:underline"
      >
        {row.original.name}
      </Link>
    </span>
  )
}

function ValueCell({ row, column }: CellContext<Features, TableRow, number | undefined>) {
  const intl = useIntl()
  const formatValue = useMetricFormat()
  const id = column.columnDef.meta?.metric
  if (id === undefined) return null
  const value = row.original.values.get(id) ?? null
  const ranked = row.original.ranked.has(id)
  const text = formatValue(metrics[id], value)
  return ranked || value === null ? (
    text
  ) : (
    /* Too few games to rank: shown, muted, and said why. */
    <Tooltip label={intl.formatMessage({ id: 'stats.table.fewGames' })}>
      <span tabIndex={0} className="text-text-muted underline decoration-dotted underline-offset-4">
        {text}
      </span>
    </Tooltip>
  )
}

const resultClass: Record<PlayResult, string> = {
  won: 'bg-action text-on-action',
  drawn: 'bg-surface-muted text-text',
  lost: 'border border-border text-text-muted',
}

/** The last results as letters, so they never rely on colour alone. */
function FormCell({ row }: CellContext<Features, TableRow>) {
  const intl = useIntl()
  const { form } = row.original.stats
  if (form.length === 0) return unknownValue
  return (
    <span className="flex justify-center gap-0.5">
      {form.map((result, index) => (
        <span
          key={index}
          className={cn(
            'inline-flex size-5 items-center justify-center rounded-sm text-xs font-bold',
            resultClass[result],
          )}
        >
          {intl.formatMessage({ id: `stats.result.${result}` })}
        </span>
      ))}
    </span>
  )
}

function MetricHeader({ column }: HeaderContext<Features, TableRow, number | undefined>) {
  const intl = useIntl()
  const id = column.columnDef.meta?.metric
  if (id === undefined) return null
  const metric = metrics[id]
  const direction = column.getIsSorted()
  const label = intl.formatMessage({ id: metric.label })
  return (
    <Tooltip
      card={
        <span className="flex max-w-64 flex-col gap-1">
          <span className="font-semibold">{label}</span>
          <span className="text-text-muted">{intl.formatMessage({ id: metric.hint })}</span>
        </span>
      }
    >
      <button
        type="button"
        data-testid={`stats-sort-${id}`}
        className="inline-flex min-h-11 w-full items-center justify-center gap-0.5 px-1 font-semibold whitespace-nowrap hover:text-text md:min-h-9"
        onClick={column.getToggleSortingHandler()}
      >
        {intl.formatMessage({ id: metric.short })}
        {/* The visible letters stay in the name; the full name follows for screen readers. */}
        <span className="sr-only">
          {colon}
          {label}
        </span>
        {direction === 'desc' ? (
          <ArrowDown aria-hidden="true" className="size-3.5" />
        ) : direction === 'asc' ? (
          <ArrowUp aria-hidden="true" className="size-3.5" />
        ) : null}
      </button>
    </Tooltip>
  )
}

function NameHeader({ column }: HeaderContext<Features, TableRow, string>) {
  const intl = useIntl()
  return (
    <button
      type="button"
      className="inline-flex min-h-11 items-center gap-1 pl-8 font-semibold md:min-h-9"
      onClick={column.getToggleSortingHandler()}
    >
      {intl.formatMessage({ id: 'stats.table.player' })}
      {column.getIsSorted() === 'asc' ? (
        <ArrowDown aria-hidden="true" className="size-3.5" />
      ) : column.getIsSorted() === 'desc' ? (
        <ArrowUp aria-hidden="true" className="size-3.5" />
      ) : null}
    </button>
  )
}

const helper = createColumnHelper<Features, TableRow>()

/** Read in this order: presence, results, attack, defence, honours, conduct. */
const tableMetrics: readonly MetricId[] = metricIds

const columns = helper.columns([
  helper.accessor((row) => row.name, {
    id: 'player',
    header: NameHeader,
    cell: PlayerCell,
    sortFn: (a, b) => collator.compare(a.original.name, b.original.name),
    sortDescFirst: false,
  }),
  ...tableMetrics.map((id) =>
    helper.accessor(
      (row): number | undefined =>
        row.ranked.has(id) ? (row.values.get(id) ?? undefined) : undefined,
      {
        id,
        header: MetricHeader,
        cell: ValueCell,
        sortFn: sortFn_basic,
        sortUndefined: 'last',
        sortDescFirst: metrics[id].lowerIsBetter !== true,
        enableGlobalFilter: false,
        meta: { metric: id },
      },
    ),
  ),
  helper.display({
    id: 'form',
    header: () => <FormHeader />,
    cell: FormCell,
  }),
])

function FormHeader() {
  const intl = useIntl()
  return (
    <Tooltip label={intl.formatMessage({ id: 'stats.table.form.hint' })}>
      <span
        tabIndex={0}
        className="inline-flex min-h-11 items-center px-1 font-semibold md:min-h-9"
      >
        {intl.formatMessage({ id: 'stats.table.form' })}
      </span>
    </Tooltip>
  )
}

function metricOf(id: string): MetricId | undefined {
  return metricIds.find((candidate) => candidate === id)
}

/** The sort a column starts with: best first. */
function bestFirst(id: MetricId | 'player'): SortingState {
  return id === 'player'
    ? [{ id, desc: false }]
    : [{ id, desc: metrics[id].lowerIsBetter !== true }]
}

/**
 * Every player and every statistic side by side. The name stays in view while
 * the numbers scroll sideways; any header sorts, best first, then the other way.
 * A group is a few dozen people, so nothing is virtualized.
 */
export function StatsTable({
  stats,
  players,
  minGames,
  initialSort,
}: {
  stats: ReadonlyMap<PlayerId, PlayerStats>
  players: ReadonlyMap<PlayerId, Player>
  minGames: number
  /** The column a ranking card opened the table at. */
  initialSort: MetricId
}) {
  const intl = useIntl()
  const searchId = useId()
  const [query, setQuery] = useState('')
  const [sorting, setSorting] = useState<SortingState>(() => bestFirst(initialSort))
  const region = useRef<HTMLDivElement>(null)
  /*
   * On a phone most columns are off to the side: bring the one the rows are
   * ordered by into view, past the sticky names, or the order looks random.
   */
  const sortedId = sorting[0]?.id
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
  }, [sortedId])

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
        const name = displayName(player)
        return [
          {
            player,
            stats: row,
            name,
            haystack: normalize(`${player.name} ${player.nickname ?? ''}`),
            values,
            ranked,
          },
        ]
      }),
    [stats, players, minGames],
  )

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
    minGames,
  }
  const table = useTable({
    features,
    columns,
    data,
    state: { sorting, globalFilter: query },
    onSortingChange: setSorting,
    enableSortingRemoval: false,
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

  const clearLabel = intl.formatMessage({ id: 'stats.table.search.clear' })
  const caption = intl.formatMessage({ id: 'stats.table.caption' })
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="relative w-full min-w-0 md:w-64">
          <label htmlFor={searchId} className="sr-only">
            {intl.formatMessage({ id: 'stats.table.search' })}
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted"
          />
          <input
            id={searchId}
            /* Not type="search": its own clear button is too small to tap. */
            type="text"
            role="searchbox"
            enterKeyHint="search"
            autoComplete="off"
            value={query}
            placeholder={intl.formatMessage({ id: 'stats.table.search' })}
            data-testid="stats-search"
            className="min-h-11 w-full rounded-full border border-border bg-surface pr-10 pl-9 text-base text-text placeholder:text-text-muted md:min-h-9 md:text-sm"
            onChange={(event) => {
              setQuery(event.target.value)
            }}
          />
          {query === '' ? null : (
            <Tooltip label={clearLabel}>
              <button
                type="button"
                aria-label={clearLabel}
                className="absolute top-1/2 right-0.5 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-text-muted hover:bg-surface-muted md:size-8"
                onClick={() => {
                  setQuery('')
                }}
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </Tooltip>
          )}
        </div>
        <p className="text-sm text-text-muted">
          <FormattedMessage id="stats.table.hint" values={{ count: minGames }} />
        </p>
      </div>
      {/* Focusable, so the columns off screen can be reached with the keyboard. */}
      <div
        ref={region}
        className="relative -mx-4 max-h-svh overflow-auto md:mx-0 md:rounded-xl md:border md:border-border"
        role="region"
        aria-label={caption}
        tabIndex={0}
      >
        <table className="w-full border-collapse text-sm" data-testid="stats-table">
          <caption className="sr-only">{caption}</caption>
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="border-b border-border">
                {headerGroup.headers.map((header) => {
                  const direction = header.column.getIsSorted()
                  const isPlayer = header.column.id === 'player'
                  return (
                    <th
                      key={header.id}
                      data-column-head={header.column.id}
                      scope="col"
                      className={cn(
                        'sticky top-0 bg-surface text-xs text-text-muted',
                        isPlayer ? 'left-0 z-3 min-w-36 text-left md:min-w-48' : 'z-2 min-w-14',
                      )}
                      aria-sort={
                        header.column.getCanSort()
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
            {rows.map((row) => (
              <tr key={row.id} className="group border-b border-border">
                {row.getAllCells().map((cell) =>
                  cell.column.id === 'player' ? (
                    <th
                      key={cell.id}
                      scope="row"
                      className="sticky left-0 z-1 h-11 max-w-44 bg-surface pr-2 text-left font-normal group-hover:bg-surface-muted md:max-w-60"
                    >
                      <table.FlexRender cell={cell} />
                    </th>
                  ) : (
                    <td
                      key={cell.id}
                      className={cn(
                        'h-11 px-1 text-center tabular-nums group-hover:bg-surface-muted',
                        cell.column.getIsSorted() !== false && 'bg-surface-muted font-semibold',
                      )}
                    >
                      <table.FlexRender cell={cell} />
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 ? (
        <EmptyState title={intl.formatMessage({ id: 'stats.table.empty' })} />
      ) : null}
    </div>
  )
}
