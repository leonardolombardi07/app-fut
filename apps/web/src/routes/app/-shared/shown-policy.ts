import { leafRules, type EntryRule } from '@repo/domain'
import { identityShown } from '@/lib/unfinished'

/**
 * A policy as this build shows and weighs it. Where identity verification is
 * hidden nobody is verified, so an `any` that offers identity or something
 * else passes only by the something else: that branch is dropped, and a
 * blocked person is told what they can still do. A rule that asks for
 * identity alone stays, as stored: it is true that it cannot be met.
 */
export function shownPolicy(rule: EntryRule): EntryRule {
  if (identityShown) return rule
  switch (rule.kind) {
    case 'all':
      return { kind: 'all', rules: rule.rules.map(shownPolicy) }
    case 'any': {
      const rest = rule.rules.filter(
        (inner) => !(inner.kind === 'signal' && inner.signal === 'identity'),
      )
      return rest.length === 0 ? rule : { kind: 'any', rules: rest.map(shownPolicy) }
    }
    case 'open':
    case 'signal':
    case 'minGames':
    case 'minReliability':
    case 'noDebt':
      return rule
  }
}

/**
 * Whether a stored rule still asks for identity with nothing to take its place
 * where verification is hidden: written before the option was hidden, it shuts
 * out everyone it binds. Its organizers are told so and shown the way to
 * change it; nothing stored changes. Local copies, so their screens preload no
 * new chunk: `goleiro/-index/hiring.tsx`, `grupo/-shared/entry-policy-fields.tsx`.
 */
export function asksHiddenIdentity(rule: EntryRule): boolean {
  if (identityShown) return false
  return leafRules(shownPolicy(rule)).some(
    (leaf) => leaf.kind === 'signal' && leaf.signal === 'identity',
  )
}
