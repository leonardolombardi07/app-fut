import { z } from 'zod'
import { GroupId, Instant, OverrideId, PlayerId, SessionId, VouchId } from './ids'

/*
 * "Verified" is not one badge but a set of signals that admins compose into
 * entry policies. A policy is data: a rule tree evaluated by `evaluateEntry`.
 */

export const TrustSignal = z.enum(['phone', 'identity', 'vouched'])
export type TrustSignal = z.infer<typeof TrustSignal>

export type EntryRule =
  | { kind: 'open' }
  | { kind: 'all'; rules: EntryRule[] }
  | { kind: 'any'; rules: EntryRule[] }
  | { kind: 'signal'; signal: TrustSignal }
  | { kind: 'minGames'; games: number }
  | { kind: 'minReliability'; percent: number }
  | { kind: 'noDebt' }

export const EntryRule: z.ZodType<EntryRule> = z.lazy(() =>
  z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('open') }),
    z.object({ kind: z.literal('all'), rules: z.array(EntryRule).min(1) }),
    z.object({ kind: z.literal('any'), rules: z.array(EntryRule).min(1) }),
    z.object({ kind: z.literal('signal'), signal: TrustSignal }),
    z.object({ kind: z.literal('minGames'), games: z.number().int().positive() }),
    z.object({ kind: z.literal('minReliability'), percent: z.number().min(0).max(100) }),
    z.object({ kind: z.literal('noDebt') }),
  ]),
)

/** A rule that tests one fact, as opposed to `all`/`any` which combine rules. */
export type LeafRule = Exclude<EntryRule, { kind: 'all' | 'any' }>

/** Everything a policy can ask about one person in one context. */
export type TrustProfile = {
  phone: boolean
  identity: boolean
  vouched: boolean
  games: number
  /** Show-up rate in percent; `null` until there is any history. */
  reliability: number | null
  hasDebt: boolean
}

export type EntryDecision = { allowed: true } | { allowed: false; unmet: LeafRule[] }

function unmetLeaves(rule: EntryRule, profile: TrustProfile): LeafRule[] {
  switch (rule.kind) {
    case 'open':
      return []
    case 'all':
      return rule.rules.flatMap((inner) => unmetLeaves(inner, profile))
    case 'any': {
      const each = rule.rules.map((inner) => unmetLeaves(inner, profile))
      /* Satisfied by any branch; otherwise report the branch closest to passing. */
      if (each.some((unmet) => unmet.length === 0)) return []
      return each.reduce((best, unmet) => (unmet.length < best.length ? unmet : best))
    }
    case 'signal':
      return profile[rule.signal] ? [] : [rule]
    case 'minGames':
      return profile.games >= rule.games ? [] : [rule]
    case 'minReliability':
      /* No history is not a failure: newcomers are covered by the other rules. */
      return profile.reliability === null || profile.reliability >= rule.percent ? [] : [rule]
    case 'noDebt':
      return profile.hasDebt ? [rule] : []
  }
}

export function evaluateEntry(rule: EntryRule, profile: TrustProfile): EntryDecision {
  const unmet = unmetLeaves(rule, profile)
  return unmet.length === 0 ? { allowed: true } : { allowed: false, unmet }
}

/** Show-up rate in percent over the sessions a player said they would attend. */
export function reliabilityOf(history: readonly { showedUp: boolean }[]): number | null {
  if (history.length === 0) return null
  const showed = history.filter((entry) => entry.showedUp).length
  return Math.round((showed / history.length) * 100)
}

/** A member answers for someone they bring in. */
export const Vouch = z.object({
  id: VouchId,
  groupId: GroupId,
  voucherId: PlayerId,
  playerId: PlayerId,
  at: Instant,
})
export type Vouch = z.infer<typeof Vouch>

/** Every fact-testing rule in a policy, in order, without the `all`/`any` structure. */
export function leafRules(rule: EntryRule): LeafRule[] {
  return rule.kind === 'all' || rule.kind === 'any' ? rule.rules.flatMap(leafRules) : [rule]
}

/**
 * The part of a group's entry policy that applies to someone of a given standing.
 * Trust signals are about letting strangers in, so they bind guests and
 * outsiders only. Regular members answer only to the debt rule, and admins to
 * nothing: they can always override their own policy.
 */
export function ruleForStanding(
  rule: EntryRule,
  standing: 'admin' | 'member' | 'guest' | 'outsider',
): EntryRule {
  if (standing === 'admin') return { kind: 'open' }
  if (standing === 'guest' || standing === 'outsider') return rule
  return leafRules(rule).some((leaf) => leaf.kind === 'noDebt')
    ? { kind: 'noDebt' }
    : { kind: 'open' }
}

/**
 * An admin let someone in although the entry policy said no. Overrides are
 * always possible and always logged: this record is appended, never edited.
 */
export const PolicyOverride = z.object({
  id: OverrideId,
  groupId: GroupId,
  sessionId: SessionId,
  playerId: PlayerId,
  /** The admin who decided. */
  by: PlayerId,
  at: Instant,
  /** What the policy asked for and the person did not meet, as plain rule kinds. */
  unmet: z.array(z.string()),
})
export type PolicyOverride = z.infer<typeof PolicyOverride>
