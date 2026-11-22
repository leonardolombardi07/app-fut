/*
 * Ratings blend several sources by confidence, and the blend is shown to the
 * player ("How is my rating calculated?"). All values are on a 1 to 5 scale.
 *
 * Skeleton formula, to be replaced by an OpenSkill-style model in the depth
 * phase. The shape of the result (value plus weighted parts) is what the UI
 * depends on.
 */

export type RatingSource = 'admin' | 'peer' | 'results'

export type RatingPart = {
  source: RatingSource
  /** This source's own estimate, 1 to 5; `null` when it has no data yet. */
  value: number | null
  /** Share of the final rating, 0 to 1. The parts sum to 1. */
  weight: number
}

export type Rating = {
  value: number
  parts: RatingPart[]
  /** 0 to 1: how much of the rating comes from observed data, not the admin's seed. */
  confidence: number
}

export type RatingInput = {
  adminRating: number
  /** Anonymous ratings from teammates, 1 to 5. */
  peerRatings: readonly number[]
  results: { won: number; drawn: number; lost: number }
}

const peerHalfLife = 4
const resultsHalfLife = 8
const maxPeerWeight = 0.35
const maxResultsWeight = 0.55

function mean(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

/** Drop the single highest and lowest rating once there are enough to spare. */
function trimmed(values: readonly number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted.length >= 5 ? sorted.slice(1, -1) : sorted
}

export function computeRating(input: RatingInput): Rating {
  const games = input.results.won + input.results.drawn + input.results.lost
  const peers = trimmed(input.peerRatings)

  const peerValue = peers.length > 0 ? mean(peers) : null
  /* Points per game mapped from [0, 3] onto the 1 to 5 scale. */
  const resultsValue =
    games > 0 ? 1 + ((input.results.won * 3 + input.results.drawn) / games / 3) * 4 : null

  const peerWeight = (maxPeerWeight * peers.length) / (peers.length + peerHalfLife)
  const resultsWeight = (maxResultsWeight * games) / (games + resultsHalfLife)
  const adminWeight = 1 - peerWeight - resultsWeight

  const value =
    input.adminRating * adminWeight +
    (peerValue ?? 0) * peerWeight +
    (resultsValue ?? 0) * resultsWeight

  return {
    value: Math.round(value * 10) / 10,
    parts: [
      { source: 'admin', value: input.adminRating, weight: adminWeight },
      { source: 'peer', value: peerValue, weight: peerWeight },
      { source: 'results', value: resultsValue, weight: resultsWeight },
    ],
    confidence: peerWeight + resultsWeight,
  }
}
