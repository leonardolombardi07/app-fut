import { z } from 'zod'

/*
 * How a pelada usually decides its next match (architecture.md section 18,
 * "The next match is a plan"; design/next-match-rules.md). Every rule only
 * prepares the panel: which option is selected and whose names are listed
 * under "Sai" and "Entra" when it opens. Nothing here starts a match or moves
 * anyone, and one tap overrides any of it for one match (`NextMatchPlan`).
 */

/** The usual change of match. "Misturar tudo" is not one: it stays a choice for one match. */
export const RotationRule = z.enum(['winnerStays', 'bothOut', 'rematch'])
export type RotationRule = z.infer<typeof RotationRule>

/**
 * What a draw does under `winnerStays`. `penalties` and `goldenGoal` settle it
 * on the pitch (design/match-deciders.md): the live screen, which asks at the
 * whistle on every level score, offers the shoot-out or the golden goal
 * first, and whoever wins stays. A level match nothing settled falls back to
 * asking.
 */
export const DrawRule = z.enum([
  'longerLeaves',
  'newerLeaves',
  'bothOut',
  'ask',
  'penalties',
  'goldenGoal',
])
export type DrawRule = z.infer<typeof DrawRule>

/** Who gives a place when only part of a team leaves. */
export const LeavesRule = z.enum(['byHand', 'mostPlayed', 'random'])
export type LeavesRule = z.infer<typeof LeavesRule>

/** Who takes a free place. */
export const EntersRule = z.enum(['line', 'byHand'])
export type EntersRule = z.infer<typeof EntersRule>

export const minWinLimit = 2
export const maxWinLimit = 9

export const RotationRules = z.object({
  rule: RotationRule,
  /** Read only under `winnerStays`. */
  draw: DrawRule,
  /** Wins in a row after which the winner leaves. Absent: no limit. Read only under `winnerStays`. */
  winLimit: z.number().int().min(minWinLimit).max(maxWinLimit).optional(),
  leaves: LeavesRule,
  enters: EntersRule,
})
export type RotationRules = z.infer<typeof RotationRules>

/** What a group plays by until it says otherwise: defaults that ask instead of deciding people. */
export const defaultRotationRules: RotationRules = {
  rule: 'winnerStays',
  draw: 'longerLeaves',
  leaves: 'byHand',
  enters: 'line',
}

/**
 * For a match written down afterwards: nobody is ever chosen, because a wrong
 * lineup silently credits the wrong people.
 */
export const recordRotationRules: RotationRules = {
  rule: 'winnerStays',
  draw: 'ask',
  leaves: 'byHand',
  enters: 'byHand',
}

/**
 * The rules a day plays by: its own when it has them, else its group's, else
 * the defaults. The one reader of the two stored fields: a day left alone
 * follows its group, a later change of the group's rules included.
 */
export function rotationRulesOf(
  session: { rotation?: RotationRules | undefined } | undefined,
  group: { rotation?: RotationRules | undefined } | undefined,
): RotationRules {
  return session?.rotation ?? group?.rotation ?? defaultRotationRules
}

export function sameRotationRules(a: RotationRules, b: RotationRules): boolean {
  return (
    a.rule === b.rule &&
    a.draw === b.draw &&
    a.winLimit === b.winLimit &&
    a.leaves === b.leaves &&
    a.enters === b.enters
  )
}
