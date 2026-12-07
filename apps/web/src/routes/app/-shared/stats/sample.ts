/**
 * Peladas over a period, or the day's matches on one pelada, where everyone
 * played the one day. The messages that say a minimum take both as values.
 */
export type Sample = { unit: 'days' | 'matches'; count: number }

export function daysSample(minGames: number): Sample {
  return { unit: 'days', count: minGames }
}
