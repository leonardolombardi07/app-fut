import {
  AttributeGroup,
  Position,
  attributesIn,
  detailValue,
  displayName,
  groupValue,
  overallOf,
  otherPositionsOf,
  scoreAt,
  type AttributeDiff,
  type AttributeKey,
  type AttributeName,
  type AttributeRef,
  type Attributes,
  type Billing,
  type Membership,
  type OverallChange,
  type Player,
  type SkillScore,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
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
import { Eye, Pencil, SlidersHorizontal, Sparkles, Trophy, UserPen } from 'lucide-react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuGroup, MenuItem } from '@/components/ui/menu'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { unknownValue } from '@/lib/punctuation'
import { needlesOf } from '@/lib/search'
import { OverallTooltip } from '../overall-tooltip'
import { ScoreChange } from '../score-change'
import { ScoreChip } from '../score-chip'
import { ColumnHeader } from './column-header'
import { PositionChip } from './position-chip'
import { ScoreInput } from './score-input'
import { type HideableColumnId, type ScoreColumnId, type Standing } from './filters'
import { PlayerAvatar } from '../../player-avatar'
import { peekOnClick, usePeek } from '../../player-peek'

export type AttributeRow = { player: Player; membership: Membership | undefined }

export type TableRow = AttributeRow & {
  /** What the table shows: the draft of a bulk edit where there is one, else what is saved. */
  attributes: Attributes
  /** What is saved, to tell what the draft changed. */
  saved: Attributes
  /** Changed in the table and not saved yet. */
  pending: boolean
  /** The last snapshot against the one before, shown beside each number. */
  diff: AttributeDiff | undefined
  rating: SkillScore | null
  /** How the overall moved the last time it was changed. */
  change: OverallChange | undefined
  standing: Standing
  /** Name and nickname, without case or accents, for the search. */
  haystack: string
}

/** What a column is, so headers and menus know what they can offer. */
export type ColumnInfo =
  | { kind: 'player' }
  | { kind: 'position' }
  /** Only there to filter by: never shown. */
  | { kind: 'facet' }
  | { kind: 'overall' }
  /** The organizers' own overall of the attributes, which they type over. */
  | { kind: 'general' }
  | { kind: 'group'; group: AttributeGroup }
  | { kind: 'detail'; group: AttributeGroup; name: AttributeName }

/** What the cells and headers need from the component; the columns themselves never change. */
export type TableMeta = {
  editable: boolean
  wrap: boolean
  /** Place in the current order, shared by equal scores. Absent while the score is unknown. */
  ranks: ReadonlyMap<string, number>
  /** Where each row is shown, top to bottom, to move up and down a column while editing. */
  shownIndex: ReadonlyMap<string, number>
  /** How many columns the order uses: more than one shows each one's place in it. */
  sortCount: number
  /** Opens the scores in a sheet: to edit them, or to read them. */
  editAttributes: (playerId: Player['id']) => void
  /** Opens what the player is marked as known for, to change it. */
  editPlaystyles: (playerId: Player['id']) => void
  /** Opens what an organizer edits about the player: position, role, payment, details. */
  editPlayer: (playerId: Player['id']) => void
  /** When the screen shows a player beside the table instead of going to the profile. */
  openPlayer: ((playerId: Player['id']) => void) | undefined
  /** The player shown beside the table, if any. */
  openId: Player['id'] | undefined
  /** When the screen can show everything about an attribute beside the table. */
  aboutAttribute: ((attribute: AttributeRef) => void) | undefined
  isOpen: (group: AttributeGroup) => boolean
  toggleDetails: (group: AttributeGroup) => void
  hide: (id: HideableColumnId) => void
  /** Opens the filters at this column. */
  filter: (id: ScoreColumnId | 'position') => void
  /** Ranks 1 to 3 are a podium only while the order is a score, best first. */
  podium: boolean
  /** The positions the table is filtered to. */
  positions: ReadonlySet<Position>
  togglePosition: (position: Position) => void
  /** Puts a score typed into a group or detail cell in the table's draft. */
  commit: (row: TableRow, info: EditableInfo, value: number) => void
}

export type EditableInfo = Extract<ColumnInfo, { kind: 'general' | 'group' | 'detail' }>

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

/* `undefined` is unknown: the table keeps those last whichever way it sorts. */
type Score = SkillScore | undefined

/** Every word typed must be in the name or nickname, in any order. */
export const personSearch: FilterFn<Features, TableRow> = Object.assign(
  (row: Row<Features, TableRow>, _columnId: string, needles: readonly string[]) =>
    needles.every((needle) => row.original.haystack.includes(needle)),
  { resolveFilterValue: (query: string) => needlesOf(query) },
)

const collator = new Intl.Collator('pt-BR')

function byName(a: Row<Features, TableRow>, b: Row<Features, TableRow>): number {
  return collator.compare(displayName(a.original.player), displayName(b.original.player))
}

/** From the goal forward, as a team lines up. */
function byPosition(a: Row<Features, TableRow>, b: Row<Features, TableRow>): number {
  return (
    Position.options.indexOf(a.original.player.position) -
    Position.options.indexOf(b.original.player.position)
  )
}

/** The words that name a column, in its header and its menus. */
export function labelOf(info: ColumnInfo): MessageKey {
  switch (info.kind) {
    case 'player':
    case 'facet':
      return 'attribute.player'
    case 'position':
      return 'attribute.table.position'
    case 'overall':
      return 'attribute.rating'
    case 'general':
      return 'attribute.table.general'
    case 'group':
      return `attribute.group.${info.group}`
    case 'detail':
      return `attribute.${info.name}`
  }
}

const valueClass = 'h-11 px-1 text-center tabular-nums md:h-9'
const headClass = 'sticky top-0 z-2 bg-surface px-0.5 text-xs'

const medals = ['text-medal-gold', 'text-medal-silver', 'text-medal-bronze'] as const

/** A place in the order: a trophy for the first three while the order is best first. */
function Rank({ rank, podium }: { rank: number | undefined; podium: boolean }) {
  const format = useFormat()
  const medal = podium && rank !== undefined ? medals[rank - 1] : undefined
  return (
    <span
      aria-hidden="true"
      className="inline-flex w-6 shrink-0 justify-end text-xs text-text-muted tabular-nums"
      data-testid="rank"
      data-rank={rank}
    >
      {medal === undefined ? (
        rank === undefined ? (
          unknownValue
        ) : (
          format.score(rank)
        )
      ) : (
        <Trophy className={cn('size-4', medal)} data-testid={`trophy-${String(rank)}`} />
      )}
    </span>
  )
}

/**
 * Place, name and the way into the scores. The name goes to the profile, where
 * an organizer also manages the member; the icon opens the scores in a sheet.
 */
function PlayerCell({ row, table }: CellContext<Features, TableRow>) {
  const peek = usePeek()
  const intl = useIntl()
  const { player, membership } = row.original
  const meta = table.options.meta
  const rank = meta?.ranks.get(row.id)
  const name = displayName(player)
  const edits = Boolean(meta?.editable && membership)
  return (
    <span className="flex w-full min-w-0 items-center gap-1">
      <Rank rank={rank} podium={meta?.podium ?? false} />
      <PlayerAvatar player={player} size="sm" className="ml-1" />
      <Link
        to="/app/jogador/$playerId"
        params={{ playerId: player.id }}
        data-testid="player-name"
        aria-current={meta?.openId === player.id || undefined}
        onClick={(event) => {
          /* A plain click shows the player beside the table; a modified one still opens the page. */
          const open = meta?.openPlayer
          if (!open) {
            peekOnClick(peek, player.id)(event)
            return
          }
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return
          event.preventDefault()
          open(player.id)
        }}
        className={cn(
          'min-w-0 flex-1 px-1 font-semibold underline-offset-4 hover:underline',
          meta?.wrap ? 'break-words' : 'truncate',
        )}
      >
        {name}
      </Link>
      {edits ? (
        <Menu
          align="start"
          openOnHover
          trigger={
            <IconButton
              label={intl.formatMessage({ id: 'attribute.table.openEditor' }, { player: name })}
              tooltip={false}
              data-testid={`edit-menu-${player.id}`}
              className="size-11 text-text-muted md:size-8"
            >
              <Pencil aria-hidden="true" className="size-3.5" />
            </IconButton>
          }
        >
          <MenuGroup heading={name}>
            <MenuItem
              icon={<SlidersHorizontal className="size-4" />}
              testId={`attributes-${player.id}`}
              onSelect={() => {
                meta?.editAttributes(player.id)
              }}
            >
              {intl.formatMessage({ id: 'attribute.table.editAttributes' })}
            </MenuItem>
            <MenuItem
              icon={<Sparkles className="size-4" />}
              testId={`playstyles-${player.id}`}
              onSelect={() => {
                meta?.editPlaystyles(player.id)
              }}
            >
              {intl.formatMessage({ id: 'attribute.table.editPlaystyles' })}
            </MenuItem>
            <MenuItem
              icon={<UserPen className="size-4" />}
              testId={`player-edit-${player.id}`}
              onSelect={() => {
                meta?.editPlayer(player.id)
              }}
            >
              {intl.formatMessage({ id: 'attribute.table.editPlayer' })}
            </MenuItem>
          </MenuGroup>
        </Menu>
      ) : (
        <IconButton
          label={intl.formatMessage({ id: 'attribute.table.openDetails' }, { player: name })}
          data-testid={`attributes-${player.id}`}
          className="size-11 text-text-muted md:size-8"
          onClick={() => {
            meta?.editAttributes(player.id)
          }}
        >
          <Eye aria-hidden="true" className="size-3.5" />
        </IconButton>
      )}
    </span>
  )
}

function keyOf(info: ColumnInfo | undefined): AttributeKey | undefined {
  switch (info?.kind) {
    case 'general':
      return 'overall'
    case 'group':
      return info.group
    case 'detail':
      return info.name
    case 'player':
    case 'position':
    case 'facet':
    case 'overall':
    case undefined:
      return undefined
  }
}

/** Changed in the table and not saved yet: a dot, and what it was in words. */
function PendingMark({ from }: { from: SkillScore | null }) {
  const intl = useIntl()
  const format = useFormat()
  const words = intl.formatMessage({ id: 'snapshot.pending' }, { from: format.score(from) })
  return (
    <span className="inline-flex size-3.5 items-center justify-center" title={words}>
      <span aria-hidden="true" className="size-2 rounded-full bg-warning" />
      <span className="sr-only">{words}</span>
    </span>
  )
}

/**
 * A group or detail score. The organizer types over it; everyone else reads it.
 * Beside it, in a slot of its own on every row so the numbers line up: how it
 * moved in the player's last snapshot or, changed in the table and not saved,
 * a mark saying so.
 */
function ScoreCell({ getValue, row, column, table }: CellContext<Features, TableRow, Score>) {
  const intl = useIntl()
  const format = useFormat()
  const value = getValue() ?? null
  const meta = table.options.meta
  const info = column.columnDef.meta?.info
  const { membership, player } = row.original
  const key = keyOf(info)
  const savedValue =
    key === undefined ? null : scoreAt(row.original.saved, key, player.position)
  const pending = row.original.pending && savedValue !== value
  const moved =
    info?.kind === 'general'
      ? row.original.change
      : key === undefined
        ? undefined
        : row.original.diff?.get(key)
  const change =
    key === undefined ? null : (
      <span className="inline-flex w-8 shrink-0 justify-start">
        {pending ? <PendingMark from={savedValue} /> : <ScoreChange change={moved} size="sm" />}
      </span>
    )
  if (
    !meta?.editable ||
    !membership ||
    (info?.kind !== 'general' && info?.kind !== 'group' && info?.kind !== 'detail')
  ) {
    return change === null ? (
      format.score(value)
    ) : (
      /* Hovering the overall shows what it is made of. */
      <OverallTooltip attributes={row.original.attributes} position={player.position}>
        <span className="inline-flex items-center justify-center gap-1">
          {format.score(value)}
          {change}
        </span>
      </OverallTooltip>
    )
  }
  const input = (
    <ScoreInput
      value={value}
      label={intl.formatMessage(
        { id: 'attribute.table.edit' },
        { column: intl.formatMessage({ id: labelOf(info) }), player: displayName(player) },
      )}
      rowIndex={meta.shownIndex.get(row.id) ?? 0}
      columnId={column.id}
      pending={pending}
      testId={`edit-${player.id}-${column.id}`}
      onCommit={(next) => {
        meta.commit(row.original, info, next)
      }}
    />
  )
  return change === null ? (
    input
  ) : (
    <OverallTooltip attributes={row.original.attributes} position={player.position}>
      <span className="flex items-center justify-center gap-1">
        {input}
        {change}
      </span>
    </OverallTooltip>
  )
}

const helper = createColumnHelper<Features, TableRow>()

/*
 * Module scope, so the table keeps its models between renders. A group and its
 * details are sibling columns: opening a group is column visibility.
 */
export const columns = helper.columns([
  helper.accessor((row) => displayName(row.player), {
    id: 'player',
    size: 232,
    minSize: 120,
    maxSize: 480,
    header: ColumnHeader,
    cell: PlayerCell,
    sortFn: byName,
    sortDescFirst: false,
    meta: {
      info: { kind: 'player' },
      headClass: 'sticky top-0 left-0 z-3 bg-surface pl-7 text-left text-xs',
      cellClass: 'sticky left-0 z-1 bg-surface text-left font-normal',
    },
  }),
  helper.accessor((row): Position => row.player.position, {
    id: 'position',
    size: 96,
    minSize: 64,
    maxSize: 240,
    header: ColumnHeader,
    cell: ({ row, table }) => {
      const meta = table.options.meta
      return (
        <PositionChip
          preferred={row.original.player.position}
          alternatives={otherPositionsOf(row.original.player)}
          filtered={meta?.positions.has(row.original.player.position) ?? false}
          onToggle={() => {
            meta?.togglePosition(row.original.player.position)
          }}
        />
      )
    },
    sortFn: byPosition,
    sortDescFirst: false,
    filterFn: 'arrHas',
    meta: {
      info: { kind: 'position' },
      headClass,
      cellClass: cn(valueClass, 'text-xs font-semibold text-text-muted'),
    },
  }),
  /* Hidden: every position someone plays, so a position filter finds main and other alike. */
  helper.accessor(
    (row): readonly Position[] => [row.player.position, ...otherPositionsOf(row.player)],
    {
      id: 'positions',
      filterFn: 'arrIncludesSome',
      getUniqueValues: (row) => [row.player.position, ...otherPositionsOf(row.player)],
      enableSorting: false,
      meta: { info: { kind: 'facet' }, headClass: '', cellClass: '' },
    },
  ),
  helper.accessor((row): Standing => row.standing, {
    id: 'standing',
    filterFn: 'arrHas',
    enableSorting: false,
    meta: { info: { kind: 'facet' }, headClass: '', cellClass: '' },
  }),
  helper.accessor((row): Billing | undefined => row.membership?.billing, {
    id: 'billing',
    filterFn: 'arrHas',
    enableSorting: false,
    meta: { info: { kind: 'facet' }, headClass: '', cellClass: '' },
  }),
  helper.accessor((row): Score => row.rating ?? undefined, {
    id: 'overall',
    size: 88,
    minSize: 64,
    maxSize: 240,
    header: ColumnHeader,
    cell: ({ getValue }) => <ScoreChip size="sm" value={getValue() ?? null} />,
    sortFn: sortFn_basic,
    sortUndefined: 'last',
    sortDescFirst: true,
    filterFn: 'inNumberRange',
    meta: { info: { kind: 'overall' }, headClass, cellClass: valueClass },
  }),
  /* Next to the rating, the number organizers set: typing it moves the rated groups together. */
  helper.accessor((row): Score => overallOf(row.attributes, row.player.position) ?? undefined, {
    id: 'general',
    /* Room for the number and its last rise or fall. */
    size: 112,
    minSize: 64,
    maxSize: 240,
    header: ColumnHeader,
    cell: ScoreCell,
    sortFn: sortFn_basic,
    sortUndefined: 'last',
    sortDescFirst: true,
    filterFn: 'inNumberRange',
    meta: {
      info: { kind: 'general' },
      headClass: cn(headClass, 'bg-surface-muted'),
      cellClass: cn(valueClass, 'bg-surface-muted font-semibold'),
    },
  }),
  ...AttributeGroup.options.flatMap((group) => [
    helper.accessor((row): Score => groupValue(row.attributes, group) ?? undefined, {
      id: group,
      /* Room for the name, the "?", the menu and the details toggle. */
      size: 160,
      minSize: 72,
      maxSize: 320,
      header: ColumnHeader,
      cell: ScoreCell,
      sortFn: sortFn_basic,
      sortUndefined: 'last',
      sortDescFirst: true,
      filterFn: 'inNumberRange',
      meta: {
        info: { kind: 'group', group },
        headClass: cn(headClass, 'bg-surface-muted'),
        cellClass: cn(valueClass, 'bg-surface-muted font-semibold'),
      },
    }),
    ...attributesIn(group).map(({ name }) =>
      helper.accessor((row): Score => detailValue(row.attributes, group, name) ?? undefined, {
        id: name,
        size: 140,
        minSize: 64,
        maxSize: 320,
        header: ColumnHeader,
        cell: ScoreCell,
        sortFn: sortFn_basic,
        sortUndefined: 'last',
        sortDescFirst: true,
        filterFn: 'inNumberRange',
        meta: {
          info: { kind: 'detail', group, name },
          headClass: cn(headClass, 'font-normal text-text-muted'),
          cellClass: valueClass,
        },
      }),
    ),
  ]),
])
