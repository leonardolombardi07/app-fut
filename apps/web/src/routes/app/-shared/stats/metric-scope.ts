import { createContext, use } from 'react'
import { type MetricScope } from './metrics'
import { unitOf, type MinimumUnit } from './sample'

/**
 * Where the statistics on screen are counted, set once by the screen (the
 * Jogadores of a group, a pelada or a championship) for every view under it:
 * the leaders, the list, the table and its sheets, Voce, Mano a mano.
 */
export const MetricScopeContext = createContext<MetricScope>('group')

export function useMetricScope(): MetricScope {
  return use(MetricScopeContext)
}

/** What the minimum of games is counted in on this screen (`sample.ts`). */
export function useMinimumUnit(): MinimumUnit {
  return unitOf(useMetricScope())
}
