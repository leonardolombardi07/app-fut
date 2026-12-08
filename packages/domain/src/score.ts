import { z } from 'zod'

/** The one scale for skill: a whole number from 0 to 100. */
export const SkillScore = z.number().int().min(0).max(100).brand<'SkillScore'>()
export type SkillScore = z.infer<typeof SkillScore>

/** Round and clamp any number onto the skill scale. */
export function skillScore(value: number): SkillScore {
  return SkillScore.parse(Math.min(100, Math.max(0, Math.round(value))))
}

/**
 * What an unknown player counts as when a number is unavoidable (balancing).
 * It is never shown as their score: an unknown score is shown as unknown.
 * The middle of the band a group's typical player sits in (72 to 76,
 * `ratingBands`): someone nobody rated is taken for typical, not for weak.
 */
export const neutralScore = skillScore(74)
