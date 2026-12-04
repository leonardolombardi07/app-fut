/**
 * What the minimum a list asks for is counted in, for the texts that say it:
 * peladas over a period, or the day's matches on one pelada, where everyone
 * played the one day. The messages that say a minimum take both as values
 * (`{unit, select, matches {...} other {...}}`).
 */
export type Sample = { unit: 'days' | 'matches'; count: number }

/** The minimum in peladas, as every list over a period says it. */
export function daysSample(minGames: number): Sample {
  return { unit: 'days', count: minGames }
}
