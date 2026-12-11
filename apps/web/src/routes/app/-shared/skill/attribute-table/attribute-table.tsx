import {
  billingOf,
  fullName,
  displayName,
  editDetail,
  setOverall,
  editGroup,
  skillScore,
  type AttributeRef,
  type Attributes,
  type Billing,
  type Player,
  Position,
  playedPositions,
  type AttributeDiff,
  type Membership,
  type OverallChange,
  type Rating,
  type GroupId,
  type ReviewAbout,
} from '@repo/domain'
import { useTable, type SortingState } from '@tanstack/react-table'
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Sheet } from '@/components/ui/sheet'
import { useSplitView } from '@/components/ui/side-panel'
import {
  removeMember,
  saveAttributes,
  setPlaystyles,
  useViewer,
  type GroupInsights,
} from '@/lib/data'
import { cn } from '@/lib/cn'
import { sameValue } from '@/lib/data/same-value'
import { normalize } from '@/lib/search'
import { Pager, usePages } from '../../data-table/pages'
import { TablePane } from '../../data-table/table-pane'
import { TiesSheet } from '../../affinity/lazy-ties-sheet'
import { reviewSheet } from '../../reviews/lazy-review-sheet'
import { ConfirmDelete } from '../../confirm-delete'
import { SpacerRow, useVirtualRows } from '../../data-table/virtual-rows'
import { sectionOf } from '../../roster-section'
import { AttributeFields } from '../attribute-editor'
import { GuideHelp } from '../attribute-guide/guide-help'
import { type RatedPeer } from '../place-in-group'
import { AttributeList } from '../attribute-list'
import { PlaystyleEditor } from '../playstyle-editor'
import { shownScore } from '../score-chip'
import {
  columns,
  features,
  labelOf,
  personSearch,
  type AttributeRow,
  type EditableInfo,
  type TableMeta,
  type TableRow,
} from './columns'
import { BulkBar, LeaveGuard } from './bulk-edit'
import { ColumnsSheet } from './columns-sheet'
import { FilterSheet, type Counts } from './filter-sheet'
import { ActionsSheet, RosterList, SortMenu } from './list'
import {
  columnFiltersOf,
  defaultSorting,
  filterCount,
  newRange,
  noFilters,
  scoreColumnOf,
  standings as allStandings,
  toggled,
  useLayout,
  visibilityOf,
  withShown,
  type Filters,
  type Layout,
  type Standing,
} from './filters'
import { PlayerSheet } from './player-sheet'
import { ratingEditor, ScaleButton } from '../rating-editor/lazy'
import { type ScalePerson } from '../rating-editor/scale'
import { Toolbar } from './toolbar'

export type { AttributeRow } from './columns'

const unrated: Attributes = {}
const noPeople: readonly ScalePerson[] = []
const noDraft: ReadonlyMap<Membership['id'], Attributes> = new Map()

function without<Value>(
  map: ReadonlyMap<Membership['id'], Value>,
  id: Membership['id'],
): ReadonlyMap<Membership['id'], Value> {
  if (!map.has(id)) return map
  const left = new Map(map)
  left.delete(id)
  return left
}

/** The order to fall back to when the columns it used are gone. */
function prunedSorting(sorting: SortingState, layout: Layout): SortingState {
  const visibility = visibilityOf(layout)
  const kept = sorting.filter(({ id }) => visibility[id] !== false)
  if (kept.length > 0) return kept
  return visibility.overall === false ? [{ id: 'player', desc: false }] : defaultSorting
}

/**
 * An organizer types scores straight into it: the edits are a draft, shown in
 * place, until saved together as one snapshot each (architecture.md 19).
 */
export function AttributeTable({
  rows,
  ratings,
  changes,
  diffs,
  editable,
  caption,
  search,
  onSearchChange,
  onOpenPlayer,
  openId,
  onAttributeInfo,
  tableKey = 'players',
  removable = false,
  affinity,
  review,
  view = 'tabela',
  lead,
}: {
  /** Keep it stable between renders: a new array rebuilds the table's rows. */
  rows: readonly AttributeRow[]
  ratings: ReadonlyMap<Player['id'], Rating>
  changes: ReadonlyMap<Player['id'], OverallChange>
  /** Each player's last snapshot against the one before, shown beside every number. */
  diffs?: ReadonlyMap<Player['id'], AttributeDiff> | undefined
  editable: boolean
  caption: string
  /** When the screen keeps the search, so it survives switching views. */
  search?: string
  onSearchChange?: (search: string) => void
  /** Shows a player beside the table when their name is pressed; without it the name goes to the profile. */
  onOpenPlayer?: (playerId: Player['id']) => void
  openId?: Player['id'] | undefined
  /** Shows everything about an attribute beside the table. Left out, its card says it all. */
  onAttributeInfo?: ((attribute: AttributeRef) => void) | undefined
  /**
   * Names the table, so its columns and rows per page are remembered on this
   * device. Tables of the same people share the default.
   */
  tableKey?: string
  /**
   * Taking members out of the group: only the group's own table offers it, a
   * pelada's or championship's is about play.
   */
  removable?: boolean
  /**
   * For organizers with `ties.edit`. `first`: a pelada's players, listed first.
   */
  affinity?: { insights: GroupInsights; first?: readonly Player['id'][] } | undefined
  /**
   * For whoever the viewer may review (`useReviewRefusal`), about what the
   * table is of: a pelada, a championship, or nothing for the group's own table.
   */
  review?:
    | { groupId: GroupId; about?: ReviewAbout; mayReview: (playerId: Player['id']) => boolean }
    | undefined
  /**
   * Both views read the same search, filters, order and draft, so switching
   * keeps them. `auto` draws both and lets the width of the nearest
   * `@container/views` show one (the list under 48rem), for a screen that has
   * not measured itself yet.
   */
  view?: 'lista' | 'tabela' | 'auto'
  lead?: ReactNode
}) {
  const intl = useIntl()
  const viewer = useViewer()
  const [ownSearch, setOwnSearch] = useState('')
  const query = search ?? ownSearch
  const [filters, setFilters] = useState<Filters>(noFilters)
  const [layout, setLayout] = useLayout(tableKey)
  const [sorting, setSorting] = useState<SortingState>(defaultSorting)
  const [sheet, setSheet] = useState<'filters' | 'columns'>()
  const [fullscreen, setFullscreen] = useState(false)
  const [editing, setEditing] = useState<{
    playerId: Player['id']
    what: 'actions' | 'attributes' | 'playstyles' | 'player' | 'remove' | 'ties'
  }>()
  const split = useSplitView()
  /*
   * While the organizer types scores, rows stay where they are: a row that
   * jumped away on every typed score would lose their place. Any new order,
   * filter or search lets them move again.
   */
  const [frozen, setFrozen] = useState<readonly string[]>()
  /*
   * By membership. Kept here and laid over the rows, not in the cells, so it
   * outlives any row that scrolls or filters out of view.
   */
  const [draft, setDraft] = useState(noDraft)
  /* Kept after closing, so the sheet slides out with its player. */
  const [reviewing, setReviewing] = useState<{ playerId: Player['id']; open: boolean }>()
  const [saving, setSaving] = useState(false)
  /*
   * What was stored when the draft first touched each player. Stored
   * attributes that differ from it were saved by someone else meanwhile, and
   * this draft would write over them: the organizer is told (the save itself
   * is last write wins, and both stay in the history).
   */
  const [bases, setBases] = useState(noDraft)
  const [scaleOpen, setScaleOpen] = useState(false)

  function edit(membership: Membership, attributes: Attributes): void {
    /* A base outlives its draft entry (a save, a discard): the first edit after that starts over. */
    if (!draft.has(membership.id)) {
      setBases((current) => new Map(current).set(membership.id, membership.attributes))
    }
    setDraft((current) => new Map(current).set(membership.id, attributes))
  }

  /** Back to what is stored, for one player. */
  function revert(membershipId: Membership['id']): void {
    setDraft((current) => without(current, membershipId))
  }

  async function save(): Promise<void> {
    /* A table is one group's; grouped anyway, so a save never mixes two. */
    const byGroup = new Map<
      Membership['groupId'],
      { membershipId: string; attributes: Attributes }[]
    >()
    for (const row of rows) {
      const attributes = row.membership && draft.get(row.membership.id)
      if (!row.membership || !attributes) continue
      const list = byGroup.get(row.membership.groupId) ?? []
      list.push({ membershipId: row.membership.id, attributes })
      byGroup.set(row.membership.groupId, list)
    }
    const sent = draft
    setSaving(true)
    const results = await Promise.all(
      [...byGroup].map(([groupId, entries]) => saveAttributes({ groupId, entries })),
    )
    setSaving(false)
    if (!results.every(Boolean)) return
    /* What was typed while it saved stays in the draft, for the next save. */
    setDraft((current) => {
      const left = new Map([...current].filter(([id, attributes]) => sent.get(id) !== attributes))
      return left.size === 0 ? noDraft : left
    })
    /* Whatever is left was typed over what this save just stored. */
    setBases((current) => new Map([...current, ...sent]))
  }

  function changeQuery(next: string): void {
    setFrozen(undefined)
    if (onSearchChange) onSearchChange(next)
    else setOwnSearch(next)
  }
  function changeFilters(next: Filters): void {
    setFrozen(undefined)
    setFilters(next)
  }
  function changeLayout(next: Layout): void {
    setLayout(next)
    setSorting((current) => prunedSorting(current, next))
  }

  /* By name first: equal and unknown scores keep the order of the data. */
  const data = useMemo(
    () =>
      rows
        .map((row): TableRow => ({
          ...row,
          attributes:
            (row.membership && draft.get(row.membership.id)) ??
            row.membership?.attributes ??
            unrated,
          saved: row.membership?.attributes ?? unrated,
          pending: row.membership !== undefined && draft.has(row.membership.id),
          diff: diffs?.get(row.player.id),
          rating: shownScore(ratings.get(row.player.id)),
          change: changes.get(row.player.id),
          standing: row.membership ? sectionOf(row.membership) : 'outside',
          haystack: normalize(`${fullName(row.player)} ${row.player.nickname ?? ''}`),
        }))
        .sort((a, b) => displayName(a.player).localeCompare(displayName(b.player), 'pt-BR')),
    [rows, ratings, changes, diffs, draft],
  )
  /* Players whose stored attributes are no longer what the draft started from. */
  const conflicts = useMemo(() => {
    const changed = new Set<Membership['id']>()
    for (const row of rows) {
      if (!row.membership || !draft.has(row.membership.id)) continue
      const base = bases.get(row.membership.id)
      if (base && !sameValue(base, row.membership.attributes)) {
        changed.add(row.membership.id)
      }
    }
    return changed
  }, [rows, bases, draft])
  /* Only while the scale is open: it is the whole group, drawn again on every move. */
  const scalePeople = useMemo(
    () =>
      scaleOpen
        ? rows.flatMap((row): ScalePerson[] =>
            row.membership
              ? [
                  {
                    player: row.player,
                    membership: row.membership,
                    attributes: draft.get(row.membership.id) ?? row.membership.attributes,
                    saved: row.membership.attributes,
                    pending: draft.has(row.membership.id),
                    conflict: conflicts.has(row.membership.id),
                    rating: ratings.get(row.player.id),
                  },
                ]
              : [],
          )
        : noPeople,
    [scaleOpen, rows, draft, conflicts, ratings],
  )
  const columnFilters = useMemo(() => columnFiltersOf(filters), [filters])
  const columnVisibility = useMemo(() => visibilityOf(layout), [layout])
  const present = useMemo(() => {
    const standing = new Set(data.map((row) => row.standing))
    const billing = new Set(
      data.flatMap((row) => (row.membership ? [billingOf(row.membership)] : [])),
    )
    const position = new Set(data.flatMap((row) => playedPositions(row.player)))
    return {
      standings: allStandings.filter((value) => standing.has(value)),
      billings: [...billing],
      positions: Position.options.filter((value) => position.has(value)),
    }
  }, [data])

  /* Filled in below, once the rows are known; cells read them while rendering. */
  const ranks = new Map<string, number>()
  const shownIndex = new Map<string, number>()
  const meta: TableMeta = {
    editable,
    wrap: layout.wrap,
    ranks,
    shownIndex,
    sortCount: sorting.length,
    podium: sorting[0]?.desc === true && scoreColumnOf(sorting[0].id) !== undefined,
    positions: filters.position,
    togglePosition: (position) => {
      changeFilters({ ...filters, position: toggled(filters.position, position) })
    },
    editAttributes: (playerId) => {
      setEditing({ playerId, what: 'attributes' })
    },
    editPlaystyles: (playerId) => {
      setEditing({ playerId, what: 'playstyles' })
    },
    editPlayer: (playerId) => {
      setEditing({ playerId, what: 'player' })
    },
    editTies: affinity
      ? (playerId) => {
          setEditing({ playerId, what: 'ties' })
        }
      : undefined,
    removeMember: removable
      ? (playerId) => {
          if (playerId !== viewer.playerId) setEditing({ playerId, what: 'remove' })
        }
      : undefined,
    viewerId: viewer.playerId,
    reviewPlayer: review
      ? (playerId) => {
          if (review.mayReview(playerId)) setReviewing({ playerId, open: true })
        }
      : undefined,
    mayReview: review?.mayReview,
    openPlayer: onOpenPlayer,
    openId,
    aboutAttribute: onAttributeInfo,
    isOpen: (group) => layout.open.has(group),
    toggleDetails: (group) => {
      changeLayout({ ...layout, open: toggled(layout.open, group) })
    },
    hide: (id) => {
      changeLayout(withShown(layout, id, false))
    },
    filter: (id) => {
      if (id !== 'position' && !filters.scores.has(id)) {
        changeFilters({ ...filters, scores: new Map([...filters.scores, [id, newRange]]) })
      }
      setSheet('filters')
    },
    commit: (row: TableRow, info: EditableInfo, value: number) => {
      if (!row.membership) return
      const from = row.attributes
      const score = skillScore(value)
      /* No "Geral acompanha" here: the stored overall stays unless its own column moves. */
      const attributes =
        info.kind === 'general'
          ? setOverall(from, score)
          : info.kind === 'group'
            ? editGroup(from, info.group, score, 'keep', row.player.position)
            : editDetail(from, info.group, info.name, score, 'keep', row.player.position)
      setFrozen((current) => current ?? shown.map((each) => each.id))
      edit(row.membership, attributes)
    },
  }

  const table = useTable({
    features,
    columns,
    data,
    state: { sorting, columnFilters, columnVisibility, globalFilter: query },
    onSortingChange: (updater) => {
      setFrozen(undefined)
      setSorting(updater)
    },
    enableSortingRemoval: false,
    columnResizeMode: 'onChange',
    globalFilterFn: personSearch,
    getColumnCanGlobalFilter: (column) => column.id === 'player',
    getRowId: (row) => row.player.id,
    meta,
  })

  const sorted = table.getRowModel().rows

  /*
   * Column widths are what the person drags, not design values, so they are
   * set on the elements here rather than as classes; TanStack's fast path for
   * resizing. With a fixed layout the columns take exactly these widths.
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
  const shown = useMemo(() => {
    if (!frozen) return sorted
    const place = new Map(frozen.map((id, index) => [id, index]))
    return [...sorted].sort((a, b) => (place.get(a.id) ?? Infinity) - (place.get(b.id) ?? Infinity))
  }, [sorted, frozen])

  /* Equal scores share a place; an unknown score has none. Names just count. */
  const primary = sorting[0]
  const primaryKind = primary ? table.getColumn(primary.id)?.columnDef.meta?.info.kind : undefined
  const byScore =
    primaryKind === 'overall' ||
    primaryKind === 'general' ||
    primaryKind === 'group' ||
    primaryKind === 'detail'
  let previous: { value: unknown; rank: number } | undefined
  shown.forEach((row, index) => {
    shownIndex.set(row.id, index)
    if (!byScore || !primary) {
      ranks.set(row.id, index + 1)
      return
    }
    const value = row.getValue(primary.id)
    if (value === undefined) return
    const rank = previous?.value === value ? previous.rank : index + 1
    ranks.set(row.id, rank)
    previous = { value, rank }
  })

  /* Places and ranks above count the whole list; a page only cuts what is drawn. */
  const region = useRef<HTMLDivElement>(null)
  const pages = usePages(shown, {
    resetOn: [query, filters, sorting],
    scroller: region,
    table: tableKey,
  })
  const virtual = useVirtualRows({ count: pages.rows.length, scroller: region, estimate: 45 })
  const columnCount = table.getVisibleLeafColumns().length

  function facet<Value>(id: string, values: readonly Value[]): ReadonlyMap<Value, number> {
    const counts = table.getColumn(id)?.getFacetedUniqueValues()
    return new Map(values.map((value) => [value, counts?.get(value) ?? 0]))
  }
  const counts: Counts = {
    standing: facet<Standing>('standing', present.standings),
    position: facet<Position>('positions', Position.options),
    billing: facet<Billing>('billing', present.billings),
  }
  const activeCount = filterCount(filters)
  const selected = rows.find((row) => row.player.id === editing?.playerId)
  /** Everyone else in the group as the table shows them, unsaved edits included. */
  function peersOf(playerId: Player['id']): RatedPeer[] {
    const peers: RatedPeer[] = []
    for (const row of rows) {
      if (row.membership === undefined || row.player.id === playerId) continue
      peers.push({
        attributes: draft.get(row.membership.id) ?? row.membership.attributes,
        position: row.player.position,
      })
    }
    return peers
  }
  /* Kept while the sheet closes, so it slides away rather than vanishing. */
  const tiesGroup =
    selected?.membership?.groupId ?? rows.find((row) => row.membership)?.membership?.groupId

  function head(kind: 'table' | 'list'): ReactNode {
    return (
      <div className="flex shrink-0 flex-col gap-2">
        <Toolbar
          query={query}
          onQueryChange={changeQuery}
          filters={filters}
          onFiltersChange={changeFilters}
          standings={present.standings}
          positions={present.positions}
          activeCount={activeCount}
          onOpenFilters={() => {
            setSheet('filters')
          }}
          onOpenColumns={() => {
            setSheet('columns')
          }}
          fullscreen={fullscreen}
          onFullscreenChange={setFullscreen}
          kind={kind}
          lead={lead}
          scale={
            editable ? (
              <ScaleButton
                onClick={() => {
                  setScaleOpen(true)
                }}
              />
            ) : undefined
          }
          sort={
            <SortMenu
              sorting={sorting}
              onSortingChange={(next) => {
                setFrozen(undefined)
                setSorting(next)
              }}
              labelOfColumn={(id) => {
                const info = table.getColumn(id)?.columnDef.meta?.info
                return intl.formatMessage({ id: info ? labelOf(info) : 'attribute.rating' })
              }}
            />
          }
        />
        {draft.size > 0 ? (
          <BulkBar
            count={draft.size}
            saving={saving}
            onSave={() => {
              void save()
            }}
            conflicts={conflicts.size}
            onDiscard={() => {
              setDraft(noDraft)
            }}
          />
        ) : null}
        {frozen ? (
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-text-muted">
            <FormattedMessage id="attribute.table.frozen" />
            <button
              type="button"
              data-testid="attribute-resort"
              className="inline-flex min-h-11 items-center font-semibold text-text underline underline-offset-4 md:min-h-8"
              onClick={() => {
                setFrozen(undefined)
              }}
            >
              <FormattedMessage id="attribute.table.resort" />
            </button>
          </p>
        ) : null}
      </div>
    )
  }

  const empty: ReactNode = (
    <>
      {shown.length === 0 ? (
        <EmptyState
          title={intl.formatMessage({ id: 'attribute.table.empty' })}
          action={
            <Button
              variant="secondary"
              data-testid="attribute-empty-clear"
              onClick={() => {
                changeFilters(noFilters)
                changeQuery('')
              }}
            >
              <FormattedMessage id="attribute.table.clear" />
            </Button>
          }
        />
      ) : null}
    </>
  )

  const sheets: ReactNode = (
    <>
      <FilterSheet
        open={sheet === 'filters'}
        onOpenChange={(open) => {
          if (!open) setSheet(undefined)
        }}
        filters={filters}
        onChange={changeFilters}
        standings={present.standings}
        billings={present.billings}
        counts={counts}
        shown={shown.length}
      />
      <ColumnsSheet
        open={sheet === 'columns'}
        onOpenChange={(open) => {
          if (!open) setSheet(undefined)
        }}
        layout={layout}
        onChange={changeLayout}
      />
      <PlayerSheet
        open={editing?.what === 'player' && selected?.membership !== undefined}
        onOpenChange={(open) => {
          if (!open) setEditing(undefined)
        }}
        player={selected?.player}
        membership={selected?.membership}
      />
      {removable ? (
        <ConfirmDelete
          open={editing?.what === 'remove' && selected?.membership !== undefined}
          onOpenChange={(open) => {
            if (!open) setEditing(undefined)
          }}
          title={intl.formatMessage(
            { id: 'member.remove.title' },
            { name: selected ? displayName(selected.player) : '' },
          )}
          description={intl.formatMessage({ id: 'member.remove.description' })}
          confirm={intl.formatMessage({ id: 'member.remove.confirm' })}
          testId="row-remove-dialog"
          onConfirm={() =>
            selected?.membership
              ? removeMember({ membershipId: selected.membership.id })
              : Promise.resolve(false)
          }
        />
      ) : null}
      {review && reviewing ? (
        <reviewSheet.Sheet
          key={reviewing.playerId}
          open={reviewing.open}
          onOpenChange={(open) => {
            setReviewing({ ...reviewing, open })
          }}
          groupId={review.groupId}
          playerId={reviewing.playerId}
          {...(review.about === undefined ? {} : { about: review.about })}
        />
      ) : null}
      {affinity && tiesGroup !== undefined ? (
        <TiesSheet
          groupId={tiesGroup}
          playerId={editing?.what === 'ties' ? selected?.player.id : undefined}
          source={{ kind: 'insights', insights: affinity.insights }}
          first={affinity.first}
          onClose={() => {
            setEditing(undefined)
          }}
        />
      ) : null}
      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={editing?.what === 'playstyles' && selected?.membership !== undefined}
        onOpenChange={(open) => {
          if (!open) setEditing(undefined)
        }}
        title={selected ? displayName(selected.player) : ''}
        help={intl.formatMessage({ id: 'playstyles.hint' })}
        testId="playstyles-sheet"
      >
        {selected?.membership ? (
          <PlaystyleEditor
            position={selected.player.position}
            value={selected.membership.playstyles ?? []}
            hintId="playstyles.editHint"
            onChange={(playstyles) => {
              /* Each tap is a live write, like the profile's playstyles tab. */
              if (selected.membership) {
                void setPlaystyles({ membershipId: selected.membership.id, playstyles })
              }
            }}
          />
        ) : null}
      </Sheet>
      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={editing?.what === 'attributes' && selected !== undefined}
        onOpenChange={(open) => {
          if (!open) setEditing(undefined)
        }}
        title={selected ? displayName(selected.player) : ''}
        description={intl.formatMessage({
          id: editable && selected?.membership ? 'snapshot.sheet.description' : 'attribute.sheet',
        })}
        actions={<GuideHelp look="button" target="scale" />}
        footer={
          editable && selected?.membership ? (
            <div className="flex sm:justify-end">
              <Button
                className="w-full sm:w-auto"
                data-testid="attribute-sheet-done"
                onClick={() => {
                  setEditing(undefined)
                }}
              >
                <FormattedMessage id="snapshot.sheet.done" />
              </Button>
            </div>
          ) : undefined
        }
      >
        {selected ? (
          editable && selected.membership ? (
            /* Part of the table's draft, like a typed cell: saved with the rest. */
            <AttributeFields
              key={selected.player.id}
              attributes={draft.get(selected.membership.id) ?? selected.membership.attributes}
              position={selected.player.position}
              peers={peersOf(selected.player.id)}
              onChange={(next) => {
                if (!selected.membership) return
                setFrozen((current) => current ?? shown.map((each) => each.id))
                edit(selected.membership, next)
              }}
            />
          ) : (
            <AttributeList
              attributes={selected.membership?.attributes ?? unrated}
              position={selected.player.position}
            />
          )
        ) : null}
      </Sheet>
      <LeaveGuard count={draft.size} />
      {editable ? (
        <ratingEditor.Sheet
          open={scaleOpen}
          onOpenChange={setScaleOpen}
          people={scalePeople}
          draftCount={draft.size}
          conflicts={conflicts.size}
          saving={saving}
          onEdit={edit}
          onRevert={revert}
          onKeepMine={(membershipId) => {
            const stored = rows.find((row) => row.membership?.id === membershipId)?.membership
            if (stored) setBases((current) => new Map(current).set(membershipId, stored.attributes))
          }}
          onSave={() => {
            void save()
          }}
          onDiscard={() => {
            setDraft(noDraft)
          }}
        />
      ) : null}
      <ActionsSheet
        open={editing?.what === 'actions' && selected !== undefined}
        onOpenChange={(open) => {
          if (!open) setEditing(undefined)
        }}
        meta={meta}
        player={selected?.player}
        membership={selected?.membership}
        onOpenPlayer={
          onOpenPlayer
            ? (playerId) => {
                setEditing(undefined)
                onOpenPlayer(playerId)
              }
            : undefined
        }
      />
    </>
  )

  /* Before the screen has measured itself both are drawn, and the container's width shows one. */
  const both = view === 'auto'
  /* The table pane holds the sheets wherever it is drawn: in full screen they must open over it. */
  const tableView: ReactNode =
    view === 'lista' ? null : (
      <div className={both ? 'hidden @3xl/views:contents' : 'contents'}>
        <TablePane
          fullscreen={fullscreen}
          onFullscreenChange={setFullscreen}
          caption={caption}
          testId="attribute"
        >
          {head('table')}
          {/* Focusable, so the columns off screen can be reached with the keyboard. */}
          <div
            ref={region}
            className={cn(
              'scroll-thin relative min-h-0 overflow-auto',
              shown.length > 0 && 'flex-1',
              !fullscreen && '-mx-4 md:mx-0',
            )}
            role="region"
            aria-label={caption}
            tabIndex={0}
          >
            <table
              ref={tableRef}
              className="table-fixed border-collapse text-sm"
              data-testid="attribute-table"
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
                <SpacerRow height={virtual.before} columns={columnCount} />
                {virtual.rows.map((item) => {
                  const row = pages.rows[item.index]
                  if (row === undefined) return null
                  return (
                    <tr
                      key={row.id}
                      ref={virtual.measure}
                      data-index={item.index}
                      className={cn(
                        'border-b border-border hover:bg-surface-muted',
                        openId === row.id && 'bg-surface-muted',
                      )}
                    >
                      {row.getVisibleCells().map((cell) => {
                        const cellMeta = cell.column.columnDef.meta
                        return cellMeta?.info.kind === 'player' ? (
                          <th key={cell.id} scope="row" className={cellMeta.cellClass}>
                            <table.FlexRender cell={cell} />
                          </th>
                        ) : (
                          <td
                            key={cell.id}
                            className={cellMeta?.cellClass}
                            data-column={cell.column.id}
                          >
                            <table.FlexRender cell={cell} />
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
                <SpacerRow height={virtual.after} columns={columnCount} />
              </tbody>
            </table>
          </div>
          <Pager pages={pages} unfiltered={data.length} testId="attribute" />
          {empty}
          {sheets}
        </TablePane>
      </div>
    )
  const listView: ReactNode =
    view === 'tabela' ? null : (
      <div
        className={cn('flex flex-col gap-2', both && '@3xl/views:hidden')}
        data-testid="attribute-list-view"
      >
        {head('list')}
        {shown.length === 0 ? null : (
          <RosterList
            rows={pages.rows}
            meta={meta}
            sortId={sorting[0]?.id}
            onPress={(playerId) => {
              /* Beside the list from tablet width; on a phone, what can be done first. */
              if (onOpenPlayer && split) onOpenPlayer(playerId)
              else setEditing({ playerId, what: 'actions' })
            }}
          />
        )}
        <Pager pages={pages} unfiltered={data.length} testId="attribute-list" />
        {empty}
        {both ? null : sheets}
      </div>
    )

  return (
    <>
      {listView}
      {tableView}
    </>
  )
}
