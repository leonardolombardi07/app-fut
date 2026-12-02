import {
  otherPositionsOf,
  type Player,
  type PlayerId,
  type PlayerStats,
  type PlayResult,
  type Position,
} from '@repo/domain'
import {
  columnFacetingFeature,
  columnFilteringFeature,
  columnResizingFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  createColumnHelper,
  createFacetedRowModel,
  createFacetedUniqueValues,
  createFilteredRowModel,
  createSortedRowModel,
  filterFn_arrHas,
  filterFn_arrIncludesSome,
  filterFn_inNumberRange,
  globalFilteringFeature,
  metaHelper,
  rowSortingFeature,
  sortFn_basic,
  tableFeatures,
  type CellContext,
  type FilterFn,
  type Row,
} from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'
import { Trophy } from 'lucide-react'
import { useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { unknownValue } from '@/lib/punctuation'
import { needlesOf } from '@/lib/search'
import { metrics, type MetricId } from '../metrics'
import { useMetricFormat } from '../metric-format'
import { ColumnHeader } from './column-header'
import { tableMetrics, type HideableColumnId, type Standing } from './filters'
import { PlayerAvatar } from '../../player-avatar'
import { peekOnClick, usePeek } from '../../player-peek'

export type TableRow = {
  player: Player
  stats: PlayerStats
  name: string
  /** Name and nickname, without case or accents, for the search. */
  haystack: string
  standing: Standing
  /** Every metric's value, `null` where the data cannot say it. */
  values: ReadonlyMap<MetricId, number | null>
  /** Rates below the minimum of games are shown but not ranked. */
  ranked: ReadonlySet<MetricId>
}

/** What a column is, so headers and menus know what they can offer. */
export type ColumnInfo =
  | { kind: 'player' }
  | { kind: 'metric'; metric: MetricId }
  | { kind: 'form' }
  /** Only there to filter by: never shown. */
  | { kind: 'facet' }

/** What the cells and headers need from the component; the columns themselves never change. */
export type TableMeta = {
  /** Place in the current order, shared by equal values. */
  places: ReadonlyMap<string, number>
  /** Trophies only while the order is a statistic, best first. */
  podium: boolean
  /** How many columns the order uses: more than one shows each one's place in it. */
  sortCount: number
  /** Shows a player beside the table; a modified click still goes to the profile. */
  openPlayer: (playerId: PlayerId) => void
  openId: PlayerId | undefined
  hide: (id: HideableColumnId) => void
  /** Opens the filters with a range on this column. */
  filter: (id: MetricId) => void
}

export const features = tableFeatures({
  columnVisibilityFeature,
  columnSizingFeature,
  columnResizingFeature,
  columnFilteringFeature,
  globalFilteringFeature,
  columnFacetingFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  facetedRowModel: createFacetedRowModel(),
  facetedUniqueValues: createFacetedUniqueValues(),
  sortedRowModel: createSortedRowModel(),
  filterFns: {
    arrHas: filterFn_arrHas,
    arrIncludesSome: filterFn_arrIncludesSome,
    inNumberRange: filterFn_inNumberRange,
  },
  tableMeta: metaHelper<TableMeta>(),
  columnMeta: metaHelper<{ info: ColumnInfo; headClass: string; cellClass: string }>(),
})
export type Features = typeof features

/** Every word typed must be in the name or nickname, in any order. */
export const playerSearch: FilterFn<Features, TableRow> = Object.assign(
  (row: Row<Features, TableRow>, _columnId: string, needles: readonly string[]) =>
    needles.every((needle) => row.original.haystack.includes(needle)),
  { resolveFilterValue: (query: string) => needlesOf(query) },
)

const collator = new Intl.Collator('pt-BR')
const medals = ['text-medal-gold', 'text-medal-silver', 'text-medal-bronze'] as const

function PlayerCell({ row, table }: CellContext<Features, TableRow, string>) {
  const peek = usePeek()
  const meta = table.options.meta
  const place = meta?.places.get(row.id)
  const medal = meta?.podium === true && place !== undefined ? medals[place - 1] : undefined
  const { player } = row.original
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
      <PlayerAvatar player={player} size="sm" />
      <Link
        to="/app/jogador/$playerId"
        params={{ playerId: player.id }}
        search={{ aba: 'estatisticas' }}
        data-testid="stats-player-name"
        aria-current={meta?.openId === player.id || undefined}
        onClick={(event) => {
          /* A plain click shows the player beside the table; a modified one still opens the page. */
          if (!meta) {
            peekOnClick(peek, player.id, { tab: 'estatisticas' })(event)
            return
          }
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return
          event.preventDefault()
          meta.openPlayer(player.id)
        }}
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
  const info = column.columnDef.meta?.info
  if (info?.kind !== 'metric') return null
  const value = row.original.values.get(info.metric) ?? null
  const ranked = row.original.ranked.has(info.metric)
  const text = formatValue(metrics[info.metric], value)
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

/** Main and other positions alike, as the roster's position filter finds them. */
function positionsOf(player: Player): readonly Position[] {
  return [player.position, ...otherPositionsOf(player)]
}

const valueClass = 'h-11 px-1 text-center tabular-nums md:h-9'
const headClass = 'sticky top-0 z-2 bg-surface px-0.5 text-xs text-text-muted'

const helper = createColumnHelper<Features, TableRow>()

/* Module scope, so the table keeps its models between renders. */
export const columns = helper.columns([
  helper.accessor((row) => row.name, {
    id: 'player',
    size: 232,
    minSize: 120,
    maxSize: 480,
    header: ColumnHeader,
    cell: PlayerCell,
    sortFn: (a, b) => collator.compare(a.original.name, b.original.name),
    sortDescFirst: false,
    meta: {
      info: { kind: 'player' },
      headClass: 'sticky top-0 left-0 z-3 bg-surface pl-7 text-left text-xs text-text-muted',
      cellClass: 'sticky left-0 z-1 bg-surface pr-2 text-left font-normal',
    },
  }),
  /* Hidden: only there to filter by who and by every position someone plays. */
  helper.accessor((row): Standing => row.standing, {
    id: 'standing',
    filterFn: 'arrHas',
    enableSorting: false,
    enableGlobalFilter: false,
    meta: { info: { kind: 'facet' }, headClass: '', cellClass: '' },
  }),
  helper.accessor((row): readonly Position[] => positionsOf(row.player), {
    id: 'positions',
    filterFn: 'arrIncludesSome',
    getUniqueValues: (row) => positionsOf(row.player),
    enableSorting: false,
    enableGlobalFilter: false,
    meta: { info: { kind: 'facet' }, headClass: '', cellClass: '' },
  }),
  ...tableMetrics.map((id) =>
    /*
     * A rate under the minimum of games has no value here, though its cell
     * shows it muted: it sorts last and a range filter leaves it out, as a
     * ranking would. A filter asks who is in the ranking, not who once
     * scored twice in their only game.
     */
    helper.accessor(
      (row): number | undefined =>
        row.ranked.has(id) ? (row.values.get(id) ?? undefined) : undefined,
      {
        id,
        /* Room for the longest letters (Craque, Golaço), the sort arrow and the menu. */
        size: 88,
        minSize: 48,
        maxSize: 240,
        header: ColumnHeader,
        cell: ValueCell,
        sortFn: sortFn_basic,
        sortUndefined: 'last',
        sortDescFirst: metrics[id].lowerIsBetter !== true,
        filterFn: 'inNumberRange',
        enableGlobalFilter: false,
        meta: { info: { kind: 'metric', metric: id }, headClass, cellClass: valueClass },
      },
    ),
  ),
  helper.display({
    id: 'form',
    size: 132,
    minSize: 96,
    maxSize: 240,
    header: ColumnHeader,
    cell: FormCell,
    meta: { info: { kind: 'form' }, headClass, cellClass: valueClass },
  }),
])
