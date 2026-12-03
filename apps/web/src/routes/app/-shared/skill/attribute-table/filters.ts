import {
  AttributeGroup,
  attributesIn,
  type AttributeName,
  type Billing,
  type Position,
} from '@repo/domain'
import {
  type ColumnFiltersState,
  type ColumnVisibilityState,
  type SortingState,
} from '@tanstack/react-table'
import { z } from 'zod'
import { rememberedChoice } from '../../data-table/remembered'
import { type RosterSection } from '../../roster-section'

/** Where someone stands in the group. `outside` is a player of the day who is not in it. */
export type Standing = RosterSection | 'outside'
export const standings: readonly Standing[] = ['admins', 'members', 'hired', 'guests', 'outside']

export type ScoreColumnId = 'overall' | 'general' | AttributeGroup | AttributeName

/** A detail and the group it opens from, in table order. */
export const details: readonly { name: AttributeName; group: AttributeGroup }[] =
  AttributeGroup.options.flatMap((group) =>
    attributesIn(group).map(({ name }) => ({ name, group })),
  )

/** Every score column, in table order. */
export const scoreColumnIds: readonly ScoreColumnId[] = [
  'overall',
  'general',
  ...AttributeGroup.options.flatMap((group) => [
    group,
    ...attributesIn(group).map(({ name }) => name),
  ]),
]

/** A score column from its id, as a select or an address gives it. */
export function scoreColumnOf(value: string): ScoreColumnId | undefined {
  return scoreColumnIds.find((id) => id === value)
}

/**
 * What else the table can show about a person, chosen in the columns sheet:
 * none by default, so the scores keep the room.
 */
export const facts = ['standing', 'billing', 'country', 'age', 'foot', 'joined'] as const
export type Fact = (typeof facts)[number]

export function factOf(value: string): Fact | undefined {
  return facts.find((fact) => fact === value)
}

/** What can be taken off the table. The player's name always stays. */
export type HideableColumnId = 'position' | ScoreColumnId | Fact

function hideableOf(value: string): HideableColumnId | undefined {
  return value === 'position' ? value : (scoreColumnOf(value) ?? factOf(value))
}

/** Inclusive, on the 0 to 100 scale. A player with no score is never inside a range. */
export type ScoreRange = { min: number; max: number }

/** Where a new score filter starts: the good ones, so it shows its effect at once. */
export const newRange: ScoreRange = { min: 70, max: 100 }

/** An empty set lets everyone through. */
export type Filters = {
  standing: ReadonlySet<Standing>
  position: ReadonlySet<Position>
  billing: ReadonlySet<Billing>
  /** In the order they were added, which is the order their chips show. */
  scores: ReadonlyMap<ScoreColumnId, ScoreRange>
}

export const noFilters: Filters = {
  standing: new Set(),
  position: new Set(),
  billing: new Set(),
  scores: new Map(),
}

/** How many filters are on, counting each set of choices once. */
export function filterCount(filters: Filters): number {
  return (
    Number(filters.standing.size > 0) +
    Number(filters.position.size > 0) +
    Number(filters.billing.size > 0) +
    filters.scores.size
  )
}

export function toggled<Value>(set: ReadonlySet<Value>, value: Value): ReadonlySet<Value> {
  const next = new Set(set)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return next
}

/** The table's own filter state, derived: the typed filters above are the source. */
export function columnFiltersOf(filters: Filters): ColumnFiltersState {
  const state: ColumnFiltersState = []
  if (filters.standing.size > 0) state.push({ id: 'standing', value: [...filters.standing] })
  if (filters.position.size > 0) state.push({ id: 'positions', value: [...filters.position] })
  if (filters.billing.size > 0) state.push({ id: 'billing', value: [...filters.billing] })
  for (const [id, range] of filters.scores) state.push({ id, value: [range.min, range.max] })
  return state
}

/**
 * Which columns show. Opening a group and hiding a column are separate
 * choices, so a hidden group never leaves its details behind, and showing it
 * again brings back the details that were open.
 */
export type Layout = {
  open: ReadonlySet<AttributeGroup>
  /** Columns shown by default and taken off. */
  hidden: ReadonlySet<Exclude<HideableColumnId, Fact>>
  /** Columns about the person that were asked for. */
  facts: ReadonlySet<Fact>
  /** Long names wrap onto more lines instead of being cut. */
  wrap: boolean
}

export const defaultLayout: Layout = {
  open: new Set(),
  hidden: new Set(),
  facts: new Set(),
  wrap: false,
}

function isFact(id: HideableColumnId): id is Fact {
  return factOf(id) !== undefined
}

/** Whether a column is on, whichever way it is chosen. */
export function isShown(layout: Layout, id: HideableColumnId): boolean {
  return isFact(id) ? layout.facts.has(id) : !layout.hidden.has(id)
}

/** The layout with a column turned on or off. */
export function withShown(layout: Layout, id: HideableColumnId, shown: boolean): Layout {
  if (isFact(id)) {
    const next = new Set(layout.facts)
    if (shown) next.add(id)
    else next.delete(id)
    return { ...layout, facts: next }
  }
  const hidden = new Set(layout.hidden)
  if (shown) hidden.delete(id)
  else hidden.add(id)
  return { ...layout, hidden }
}

export function visibilityOf(layout: Layout): ColumnVisibilityState {
  const visibility: ColumnVisibilityState = {
    positions: false,
    position: !layout.hidden.has('position'),
    overall: !layout.hidden.has('overall'),
    general: !layout.hidden.has('general'),
  }
  for (const fact of facts) visibility[fact] = layout.facts.has(fact)
  for (const group of AttributeGroup.options) visibility[group] = !layout.hidden.has(group)
  for (const { name, group } of details) {
    visibility[name] =
      layout.open.has(group) && !layout.hidden.has(group) && !layout.hidden.has(name)
  }
  return visibility
}

export const defaultSorting: SortingState = [{ id: 'overall', desc: true }]

/* Stored as lists; a column that no longer exists is dropped on reading. */
const StoredLayout = z.object({
  open: z
    .array(z.string())
    .transform(
      (ids): ReadonlySet<AttributeGroup> =>
        new Set(AttributeGroup.options.filter((group) => ids.includes(group))),
    ),
  hidden: z.array(z.string()).transform(
    (ids): ReadonlySet<Exclude<HideableColumnId, Fact>> =>
      new Set(
        ids.flatMap((id) => {
          const known = hideableOf(id)
          return known === undefined || isFact(known) ? [] : [known]
        }),
      ),
  ),
  facts: z
    .array(z.string())
    .transform((ids): ReadonlySet<Fact> => new Set(facts.filter((fact) => ids.includes(fact)))),
  wrap: z.boolean(),
})

/** Which columns a table shows, remembered per table on this device. */
export const useLayout = rememberedChoice<Layout>({
  what: 'columns',
  schema: StoredLayout,
  fallback: defaultLayout,
  toStored: (layout) => ({
    open: [...layout.open],
    hidden: [...layout.hidden],
    facts: [...layout.facts],
    wrap: layout.wrap,
  }),
})
