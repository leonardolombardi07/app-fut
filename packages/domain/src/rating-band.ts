import { skillScore, type SkillScore } from './score'

/*
 * The narrow band ratings are kept in (architecture.md, "Skill and
 * friendship"): relative to the group, the typical player at 72 to 76, the
 * best about 85. The guide teaches it; this is the same band as data, for
 * whatever draws a scale or measures a group against it.
 */

export const ratingBands = [
  { band: 'rare', from: 90, to: 100 },
  { band: 'best', from: 83, to: 89 },
  { band: 'good', from: 77, to: 82 },
  { band: 'typical', from: 72, to: 76 },
  { band: 'below', from: 65, to: 71 },
  { band: 'low', from: 0, to: 64 },
] as const

export type RatingBand = (typeof ratingBands)[number]['band']

export function ratingBandOf(score: number): RatingBand {
  return ratingBands.find((each) => score >= each.from)?.band ?? 'low'
}

/**
 * Where a first, coarse placement in a band lands. Nobody is put at 90 or
 * above by a shortcut: that is said one point at a time.
 */
export const bandTargets = [
  { band: 'best', score: skillScore(85) },
  { band: 'good', score: skillScore(79) },
  { band: 'typical', score: skillScore(74) },
  { band: 'below', score: skillScore(68) },
  { band: 'low', score: skillScore(62) },
] as const satisfies readonly { band: RatingBand; score: SkillScore }[]

/** The middle of a group's scores, a whole number. `null` for none. */
export function medianScore(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  const high = sorted[middle] ?? 0
  const low = sorted[sorted.length % 2 === 0 ? middle - 1 : middle] ?? high
  return Math.round((low + high) / 2)
}

const typical = { from: 72, to: 76 }
/** The best of a group sits about this far above its typical player, the lowest about that far below. */
const reach = { above: 11, below: 12 }
/** A group this far past the reach is worth telling; a point or two is not. */
const slack = 2
/* Fewer scores than this say nothing about a group's spread. */
const fewest = 4

export type BandFit = {
  from: { median: number; top: number; bottom: number }
  to: { median: number; top: number; bottom: number }
  /** Where one score goes. Never reorders two scores; close ones may meet. */
  apply: (score: number) => SkillScore
}

/**
 * How a group's scores for one number would move to sit in the band: the
 * middle into 72 to 76, and the distances above and below it shrunk (never
 * stretched) until the best is about 11 over the middle and the lowest about
 * 12 under. `undefined` when the group already fits, or is too small to say.
 */
export function fitToBand(values: readonly number[]): BandFit | undefined {
  const median = medianScore(values)
  if (median === null || values.length < fewest) return undefined
  const top = Math.max(...values)
  const bottom = Math.min(...values)
  const middle = Math.min(typical.to, Math.max(typical.from, median))
  const wideAbove = top - median > reach.above + slack
  const wideBelow = median - bottom > reach.below + slack
  if (middle === median && !wideAbove && !wideBelow) return undefined
  const above = wideAbove ? reach.above / (top - median) : 1
  const below = wideBelow ? reach.below / (median - bottom) : 1
  const centre = median
  function apply(score: number): SkillScore {
    return skillScore(middle + (score - centre) * (score >= centre ? above : below))
  }
  return {
    from: { median, top, bottom },
    to: { median: middle, top: apply(top), bottom: apply(bottom) },
    apply,
  }
}
