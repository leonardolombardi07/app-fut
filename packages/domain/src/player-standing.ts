import { z } from 'zod'
import { Instant, PlayerId } from './ids'

/*
 * What a member is to their group, and a Player's standing (C24.14). A leaf
 * module: `player.ts` and `group.ts` both read it, and it imports neither.
 */

export const MemberRole = z.enum(['admin', 'member', 'guest'])
export type MemberRole = z.infer<typeof MemberRole>

/**
 * How a member pays: the monthly fee, the drop-in fee per day, a hired
 * goalkeeper who is paid, or `unset`: nobody said, so no fee is charged
 * (decided 2026-12-08, C20.4). Every way into a group starts at `unset`; only
 * an organizer marks the other three. Read it only through `billingOf`.
 *
 * `unset` was learned one release before it was stored (row shape 4). In
 * that release a billing not set was stored as `dropIn`; the row upgrade
 * `20261209_billing_unset` turned those rows into `unset`, and `dropIn` is a
 * real mark from then on (architecture.md section 20, "Members and how they
 * pay").
 */
export const Billing = z.enum(['monthly', 'dropIn', 'hired', 'unset'])
export type Billing = z.infer<typeof Billing>

/**
 * A Player's standing in its group (docs/design/person-player.md, section
 * 2.2): what absorbs `Membership` and its archive. Written from P2 on; a row
 * without one is of today's shape, and its membership (or archived one) says
 * it. Read only through `@repo/mocks` `standing.ts` (and its readers).
 *
 * - `member`: today's membership, without its id (kept on the Player as
 *   `membershipId`) and without the group's view (on the Player).
 * - `visitor`: named in the group's rows without being a member, as a hired
 *   keeper. Reads and does nothing a member does (`outsider`).
 * - `left`: was a member, and keeps what they had, so putting the removal
 *   back is exact (`outsider` meanwhile).
 */
export const PlayerStanding = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('member'),
    role: MemberRole,
    billing: Billing,
    invitedBy: PlayerId.optional(),
    joinedAt: Instant,
  }),
  z.object({ kind: z.literal('visitor') }),
  z.object({
    kind: z.literal('left'),
    role: MemberRole,
    billing: Billing,
    invitedBy: PlayerId.optional(),
    joinedAt: Instant,
    /** Absent as on an archived membership of before that field: bounded by their last day. */
    leftAt: Instant.optional(),
  }),
])
export type PlayerStanding = z.infer<typeof PlayerStanding>
