import { createContext, use } from 'react'
import { type MetricScope } from './metrics'

/**
 * Where the statistics on screen are counted, set once by the screen (the
 * Jogadores of a group, a pelada or a championship) for every view under it:
 * the leaders, the list, the table and its sheets, Voce, Mano a mano.
 */
export const MetricScopeContext = createContext<MetricScope>('group')

export function useMetricScope(): MetricScope {
  return use(MetricScopeContext)
}
