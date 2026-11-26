import { neutralScore, skillScore, type SkillScore } from './score'

/*
 * Ratings blend several sources by confidence, and the blend is shown to the
 * player ("How is my rating calculated?"). All values are on the 0 to 100
 * scale of the attributes.
 *
 * Skeleton formula, to be replaced by an OpenSkill-style model in the depth
 * phase. The shape of the result (value plus weighted parts) is what the UI
 * depends on.
 */

export type RatingSource = 'admin' | 'peer' | 'results'

export type RatingPart = {
  source: RatingSource
  /** This source's own estimate, 0 to 100; `null` when it has no data yet. */
  value: number | null
  /** Share of the final rating, 0 to 1. The parts sum to 1. */
  weight: number
}

export type Rating = {
  value: SkillScore
  /** Nothing is known: `value` is the neutral stand-in and must be shown as unknown. */
  provisional: boolean
  parts: RatingPart[]
  /** 0 to 1: how much of the rating comes from observed data, not the admin's seed. */
  confidence: number
}

export type RatingInput = {
  /** The overall of the attributes the organizers set. */
  overall: SkillScore | null
  /** Anonymous ratings from teammates, 1 to 5. */
  peerRatings: readonly number[]
  results: { won: number; drawn: number; lost: number }
}

const peerHalfLife = 4
const resultsHalfLife = 8
const maxPeerWeight = 0.35
const maxResultsWeight = 0.55
/** Points between losing every game and winning every game. */
const formRange = 30

/** Teammates rate in 1 to 5: 3 is the neutral score and each step is 12 points. */
export function scoreOfStars(stars: number): SkillScore {
  return skillScore(neutralScore + (stars - 3) * 12)
}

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

  const peerValue = peers.length > 0 ? scoreOfStars(mean(peers)) : null
  const base = input.overall ?? neutralScore
  /*
   * Results say better or worse than expected, not how good: winning half the
   * games leaves the player where the attributes put them.
   */
  const resultsValue =
    games > 0
      ? skillScore(base + ((input.results.won + input.results.drawn / 2) / games - 0.5) * formRange)
      : null

  const peerWeight = (maxPeerWeight * peers.length) / (peers.length + peerHalfLife)
  const resultsWeight = (maxResultsWeight * games) / (games + resultsHalfLife)
  const adminWeight = 1 - peerWeight - resultsWeight

  const value =
    base * adminWeight + (peerValue ?? 0) * peerWeight + (resultsValue ?? 0) * resultsWeight

  return {
    value: skillScore(value),
    provisional: input.overall === null && games === 0 && peers.length === 0,
    parts: [
      { source: 'admin', value: input.overall, weight: adminWeight },
      { source: 'peer', value: peerValue, weight: peerWeight },
      { source: 'results', value: resultsValue, weight: resultsWeight },
    ],
    confidence: peerWeight + resultsWeight,
  }
}
