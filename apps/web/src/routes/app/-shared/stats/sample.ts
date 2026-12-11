import { type MetricScope } from './metrics'

/**
 * What the minimum counts: peladas over a group's period (`days`), the days
 * a championship was played (`gameDays`), or the day's matches on one pelada,
 * where everyone played the one day. The messages that say a minimum take
 * the unit as a value, so each names what is counted.
 */
export type Sample = { unit: MinimumUnit; count: number }

export type MinimumUnit = 'days' | 'gameDays' | 'matches'

/** The unit the minimum is counted in where the numbers are counted. */
export function unitOf(scope: MetricScope): MinimumUnit {
  return scope === 'session' ? 'matches' : scope === 'competition' ? 'gameDays' : 'days'
}

export function daysSample(minGames: number): Sample {
  return { unit: 'days', count: minGames }
}
