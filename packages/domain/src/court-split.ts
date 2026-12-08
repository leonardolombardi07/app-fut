import { billingOf, type Membership } from './group'
import { type PlayerId } from './ids'
import { type Party, type Share } from './ledger'
import { centavos, splitEvenly, type Centavos } from './money'

/** Why someone who played is left out of the court split. */
export type CourtLeftOut = 'monthly' | 'hired'

/**
 * A day's court cost among who played (decided 2026-12-08, C20.5): everyone
 * present counts for an equal part, the parts of those who pay per day are
 * theirs, and the parts of members billed monthly (their fee covers the court)
 * and of a hired goalkeeper (paid to come) are the pot's. Someone whose
 * billing is not set, or who is not a member, pays their part.
 *
 * - `payers`: who is charged. With nobody left out they divide it all as
 *   `splitEvenly` does (a centavo more for the first ones when it does not
 *   divide evenly); with someone left out each pays exactly `each`, the
 *   total over everyone present rounded down, and the pot takes the centavos
 *   left over, so "each" is true of every payer.
 * - `leftOut`: who is not, and why.
 * - `pot`: what the pot carries; all of it when nobody is left to charge.
 * - `shares`: the expense's shares, payers first in the order given, then
 *   the pot's; empty when nobody was present.
 */
export type CourtSplit = {
  payers: PlayerId[]
  leftOut: { playerId: PlayerId; reason: CourtLeftOut }[]
  each: Centavos
  pot: Centavos
  shares: Share[]
}

/** Why a membership keeps someone out of the court split, if it does. */
export function courtLeftOut(membership: Pick<Membership, 'billing'> | undefined) {
  if (membership === undefined) return undefined
  const billing = billingOf(membership)
  return billing === 'monthly' || billing === 'hired' ? billing : undefined
}

/**
 * `present` in the order they answered; `membershipOf` gives each one's
 * membership in the group, if they have one.
 */
export function courtSplit(
  total: Centavos,
  present: readonly PlayerId[],
  membershipOf: (playerId: PlayerId) => Pick<Membership, 'billing'> | undefined,
): CourtSplit {
  if (present.length === 0) {
    return { payers: [], leftOut: [], each: centavos(0), pot: centavos(0), shares: [] }
  }
  const payers: PlayerId[] = []
  const leftOut: CourtSplit['leftOut'] = []
  for (const playerId of present) {
    const reason = courtLeftOut(membershipOf(playerId))
    if (reason === undefined) payers.push(playerId)
    else leftOut.push({ playerId, reason })
  }
  if (leftOut.length === 0) {
    const parts = splitEvenly(total, present.length)
    return {
      payers,
      leftOut,
      each: parts[0] ?? centavos(0),
      pot: centavos(0),
      shares: payers.map((party, index) => ({ party, amount: parts[index] ?? centavos(0) })),
    }
  }
  const each = centavos(Math.floor(total / present.length))
  const pot = centavos(total - each * payers.length)
  const shares: Share[] = payers.map((party) => ({ party, amount: each }))
  if (pot > 0) shares.push({ party: 'pot' satisfies Party, amount: pot })
  return { payers, leftOut, each, pot, shares }
}
