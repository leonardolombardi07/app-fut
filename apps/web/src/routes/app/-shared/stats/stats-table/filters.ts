import { type Position } from '@repo/domain'
import {
  type ColumnFiltersState,
  type ColumnVisibilityState,
  type SortingState,
} from '@tanstack/react-table'
import { type Standing } from '../../skill/attribute-table/filters'
import {
  inScope,
  metricIds,
  metricOrder,
  metrics,
  type MetricId,
  type MetricScope,
} from '../metrics'

export type { Standing }

/** The table's columns are the catalogue, in its order and families (`metrics.ts`). */
export const tableMetrics: readonly MetricId[] = metricOrder

/** The player's name always stays. */
export type HideableColumnId = MetricId | 'form'

/** Inclusive, in the metric's own unit: goals, a rate per game, a percentage. */
export type MetricRange = { min: number; max: number }

/** An empty set lets everyone through. */
export type Filters = {
  standing: ReadonlySet<Standing>
  position: ReadonlySet<Position>
  /** In the order they were added, which is the order their chips show. */
  ranges: ReadonlyMap<MetricId, MetricRange>
}

export const noFilters: Filters = { standing: new Set(), position: new Set(), ranges: new Map() }

/** Counting each set of choices once. */
export function filterCount(filters: Filters): number {
  return Number(filters.standing.size > 0) + Number(filters.position.size > 0) + filters.ranges.size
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
  for (const [id, range] of filters.ranges) {
    state.push({ id, value: [Math.min(range.min, range.max), Math.max(range.min, range.max)] })
  }
  return state
}

/** What is hidden by hand, and what means nothing where the numbers are counted. */
export function visibilityOf(
  hidden: ReadonlySet<HideableColumnId>,
  scope: MetricScope,
): ColumnVisibilityState {
  const visibility: ColumnVisibilityState = {
    standing: false,
    positions: false,
    form: !hidden.has('form'),
  }
  for (const id of metricIds) visibility[id] = !hidden.has(id) && inScope(scope, id)
  return visibility
}

export function metricOf(id: string): MetricId | undefined {
  return metricIds.find((candidate) => candidate === id)
}

export function bestFirst(id: MetricId | 'player'): SortingState {
  return id === 'player'
    ? [{ id, desc: false }]
    : [{ id, desc: metrics[id].lowerIsBetter !== true }]
}

/** The order to fall back to when the columns it used are gone. */
export function prunedSorting(
  sorting: SortingState,
  hidden: ReadonlySet<HideableColumnId>,
): SortingState {
  const kept = sorting.filter(({ id }) => {
    const metric = metricOf(id)
    return metric === undefined || !hidden.has(metric)
  })
  return kept.length > 0 ? kept : bestFirst('player')
}
