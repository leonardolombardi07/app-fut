import { z } from 'zod'
import { AttachmentList } from './attachment'
import {
  CompetitionId,
  GroupId,
  Instant,
  LedgerEntryId,
  PaymentClaimId,
  PlayerId,
  PoolId,
  SessionId,
} from './ids'
import { EntryNote, PaymentMethod, type LedgerAccess } from './ledger'
import { Centavos } from './money'

/*
 * A player saying they paid the pot (architecture.md section 20, "Paid, said
 * and confirmed"). It is not money: the caixa holds only what an organizer
 * confirmed, so a claim is a record of its own and never a ledger entry. It
 * moves once, from pending to confirmed, refused or withdrawn, and keeps who
 * moved it and when. Confirming writes the one payment the organizer would
 * have recorded by hand and names it here (`entryId`), so the ledger's rows
 * keep their shape and stay append-only.
 *
 * A Pix provider, once there is one, confirms the same record the same way:
 * its webhook moves a pending claim to confirmed and writes the same payment.
 * Only who decided changes (a provider instead of an organizer), which that
 * release adds as an optional field.
 */

const positive = Centavos.refine((value) => value > 0, 'Amount must be positive')

const claimBase = {
  id: PaymentClaimId,
  groupId: GroupId,
  /** Who says they paid: always the one who made the claim. They pay the pot. */
  playerId: PlayerId,
  amount: positive,
  /** Pix or cash, as the player says. */
  method: PaymentMethod.optional(),
  /** The fee it pays, in full: confirming marks that fee paid. */
  settles: LedgerEntryId.optional(),
  /** Where the payment counts once confirmed, as a payment recorded by hand would. */
  poolId: PoolId.optional(),
  sessionId: SessionId.optional(),
  competitionId: CompetitionId.optional(),
  note: EntryNote.optional(),
  /** A receipt the player uploaded themself. */
  attachments: AttachmentList.default([]),
  /** When the player said it. */
  at: Instant,
}

export const PaymentClaim = z.discriminatedUnion('state', [
  /** Waiting for an organizer: nothing in the caixa moved. */
  z.object({ ...claimBase, state: z.literal('pending') }),
  /** An organizer saw the money: `entryId` is the payment it became. */
  z.object({
    ...claimBase,
    state: z.literal('confirmed'),
    decidedBy: PlayerId,
    decidedAt: Instant,
    entryId: LedgerEntryId,
  }),
  /** An organizer did not see the money. The caixa never knew of it. */
  z.object({
    ...claimBase,
    state: z.literal('refused'),
    decidedBy: PlayerId,
    decidedAt: Instant,
    /** Why, in the organizer's words, for the player. */
    reason: EntryNote.optional(),
  }),
  /** The player took it back before anyone decided. */
  z.object({ ...claimBase, state: z.literal('withdrawn'), decidedAt: Instant }),
])
export type PaymentClaim = z.infer<typeof PaymentClaim>
export type PaymentClaimState = PaymentClaim['state']
export type PendingClaim = Extract<PaymentClaim, { state: 'pending' }>

/** Anyone in the group may say they paid it, a guest too; someone outside may not. */
export function mayClaimPayment(access: LedgerAccess): boolean {
  return access.sees !== 'none'
}

/** Only who manages the caixa confirms or refuses: they are the ones who see the money arrive. */
export function mayDecideClaim(access: LedgerAccess): boolean {
  return access.manage
}

/** A claim is the claimant's and the caixa managers': it says who paid what. */
export function seesClaim(
  access: LedgerAccess,
  viewer: PlayerId,
  claim: Pick<PaymentClaim, 'playerId'>,
): boolean {
  return access.manage || claim.playerId === viewer
}

export function isPending(claim: PaymentClaim): claim is PendingClaim {
  return claim.state === 'pending'
}

/** The pending claims, oldest first: the order the organizer answers them. */
export function pendingClaims(claims: readonly PaymentClaim[]): PendingClaim[] {
  return claims.filter(isPending).sort((a, b) => a.at.localeCompare(b.at))
}

/** What a player says they paid and nobody has decided yet. Their balance does not count it. */
export function claimedByPlayer(claims: readonly PaymentClaim[], playerId: PlayerId): Centavos {
  let total = 0
  for (const claim of claims) {
    if (claim.state === 'pending' && claim.playerId === playerId) total += claim.amount
  }
  return Centavos.parse(total)
}

/** The fees someone already said they paid: offered again only once that claim is decided. */
export function claimedCharges(claims: readonly PaymentClaim[]): Set<LedgerEntryId> {
  const charges = new Set<LedgerEntryId>()
  for (const claim of claims) {
    if (claim.state === 'pending' && claim.settles !== undefined) charges.add(claim.settles)
  }
  return charges
}

/** How many of their own refused claims a player is sent back: the device shows the recent ones. */
export const refusalsSent = 10

/**
 * The claims still open for a reader, as `groupMoney` sends them: every
 * pending claim they may see (`seesClaim`: their own, or all of them for who
 * manages the caixa), oldest first, then their own latest refusals, newest
 * first, so they learn why. No clock: which refusals are recent enough to
 * show is the device's to say, so the answer never goes stale while nothing
 * moves.
 */
export function openClaims(
  claims: readonly PaymentClaim[],
  access: LedgerAccess,
  viewer: PlayerId,
): PaymentClaim[] {
  const seen = claims.filter((claim) => seesClaim(access, viewer, claim))
  const refused = seen
    .filter(
      (claim): claim is Extract<PaymentClaim, { state: 'refused' }> =>
        claim.state === 'refused' && claim.playerId === viewer,
    )
    .sort((a, b) => b.decidedAt.localeCompare(a.decidedAt) || (a.id < b.id ? -1 : 1))
    .slice(0, refusalsSent)
  return [...pendingClaims(seen), ...refused]
}

/** How many claims wait for this reader to decide: none for who does not decide them. */
export function claimsToConfirm(claims: readonly PaymentClaim[], access: LedgerAccess): number {
  return mayDecideClaim(access) ? claims.filter(isPending).length : 0
}
