import { type EntryRule } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { prototypeEnabled } from '@/lib/data'
import { identityShown } from '@/lib/unfinished'

/*
 * Who may ask for a spot, as an organizer picks it when opening a call: from
 * Descobrir's sheet and from a pelada's goalkeeper page alike.
 */

/** From lightest to strictest. */
export const callPolicies = {
  open: { kind: 'open' },
  phone: { kind: 'signal', signal: 'phone' },
  reliable: {
    kind: 'all',
    rules: [
      { kind: 'signal', signal: 'phone' },
      { kind: 'minReliability', percent: 85 },
    ],
  },
  identity: { kind: 'signal', signal: 'identity' },
} as const satisfies Record<string, EntryRule>
export type CallPolicyKey = keyof typeof callPolicies

/** Identity is offered only where the area is shown: nobody can be verified elsewhere. */
export const callPolicyKeys: readonly CallPolicyKey[] = identityShown
  ? ['open', 'phone', 'reliable', 'identity']
  : ['open', 'phone', 'reliable']

/** Where sign-in is real, the phone signal is an account. */
export const callPolicyLabel: Record<CallPolicyKey, MessageKey> = {
  open: 'discover.open.policy.open',
  phone: prototypeEnabled ? 'discover.open.policy.phone' : 'discover.open.policy.account',
  reliable: prototypeEnabled
    ? 'discover.open.policy.reliable'
    : 'discover.open.policy.reliable.account',
  identity: 'discover.open.policy.identity',
}
