import { neutralScore, skillScore, type SkillScore } from './score'

/*
 * The rating ("Nota") blends the organizers' attributes, peer reviews and results, each weighted
 * by how much data it has; the blend is shown to the player. All values are on the attributes'
 * 0 to 100 scale. A placeholder formula for an OpenSkill-style model: the UI depends only on the
 * shape of the result (a value plus weighted parts).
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
  /**
   * What the reviewers say (`peerOf`): the trimmed mean of each reviewer's
   * latest main score, 0 to 100, and how many they are. `null` under
   * `minReviewersShown` reviewers, for everyone: a lone review folded into a
   * rating anyone sees could be worked back out of it.
   */
  peer: { mean: number; count: number } | null
  results: { won: number; drawn: number; lost: number }
}

const peerHalfLife = 4
const resultsHalfLife = 8
const maxPeerWeight = 0.35
const maxResultsWeight = 0.55
/** Points between losing every game and winning every game. */
const formRange = 30

/**
 * The mean without the single highest and lowest once there are five to spare,
 * so one extreme opinion moves little. `null` for no values.
 */
export function trimmedMean(values: readonly number[]): number | null {
  const sorted = [...values].sort((a, b) => a - b)
  const kept = sorted.length >= 5 ? sorted.slice(1, -1) : sorted
  return kept.length === 0 ? null : kept.reduce((sum, value) => sum + value, 0) / kept.length
}

export function computeRating(input: RatingInput): Rating {
  const games = input.results.won + input.results.drawn + input.results.lost
  const peers = input.peer?.count ?? 0
  const peerValue = input.peer === null ? null : skillScore(input.peer.mean)
  const base = input.overall ?? neutralScore
  /*
   * Results say better or worse than expected, not how good: winning half the
   * games leaves the player where the attributes put them.
   */
  const resultsValue =
    games > 0
      ? skillScore(base + ((input.results.won + input.results.drawn / 2) / games - 0.5) * formRange)
      : null

  const peerWeight = (maxPeerWeight * peers) / (peers + peerHalfLife)
  const resultsWeight = (maxResultsWeight * games) / (games + resultsHalfLife)
  const adminWeight = 1 - peerWeight - resultsWeight

  const value =
    base * adminWeight + (peerValue ?? 0) * peerWeight + (resultsValue ?? 0) * resultsWeight

  return {
    value: skillScore(value),
    provisional: input.overall === null && games === 0 && peers === 0,
    parts: [
      { source: 'admin', value: input.overall, weight: adminWeight },
      { source: 'peer', value: peerValue, weight: peerWeight },
      { source: 'results', value: resultsValue, weight: resultsWeight },
    ],
    confidence: peerWeight + resultsWeight,
  }
}

/**
 * A rating as it would be with another overall from the organizers, for
 * showing what an unsaved change does to balance. Peers keep their say, and
 * results still move the player the same distance around the new overall. A
 * reading of `rating` alone: nothing about the player is read again.
 */
export function ratingWithOverall(rating: Rating, overall: SkillScore | null): Rating {
  function weightOf(source: RatingSource): number {
    return rating.parts.find((part) => part.source === source)?.weight ?? 0
  }
  function valueOf(source: RatingSource): number | null {
    return rating.parts.find((part) => part.source === source)?.value ?? null
  }
  const before = valueOf('admin') ?? neutralScore
  const base = overall ?? neutralScore
  const peerValue = valueOf('peer')
  const form = valueOf('results')
  const resultsValue = form === null ? null : skillScore(form - before + base)
  const value =
    base * weightOf('admin') +
    (peerValue ?? 0) * weightOf('peer') +
    (resultsValue ?? 0) * weightOf('results')
  return {
    value: skillScore(value),
    provisional: overall === null && peerValue === null && resultsValue === null,
    parts: [
      { source: 'admin', value: overall, weight: weightOf('admin') },
      { source: 'peer', value: peerValue, weight: weightOf('peer') },
      { source: 'results', value: resultsValue, weight: weightOf('results') },
    ],
    confidence: rating.confidence,
  }
}
