import { z } from 'zod'
import { GroupId, Instant, InviteId, MembershipId, PlayerId, SessionId, VenueId } from './ids'
import { Centavos } from './money'
import { EntryRule } from './trust'

export const GameFormat = z.enum(['futsal', 'society', 'campo'])
export type GameFormat = z.infer<typeof GameFormat>

export const Venue = z.object({
  id: VenueId,
  name: z.string().min(1),
  neighborhood: z.string().min(1),
  city: z.string().min(1),
  courts: z.array(z.object({ name: z.string().min(1), format: GameFormat })).min(1),
})
export type Venue = z.infer<typeof Venue>

/** The Group is the root: a set of people who play together. */
export const Group = z.object({
  id: GroupId,
  name: z.string().min(1),
  format: GameFormat,
  /** Players on court per team, goalkeeper included. */
  playersPerTeam: z.number().int().min(2).max(11),
  venueId: VenueId,
  /** 0 is Sunday. */
  weekday: z.number().int().min(0).max(6),
  /** Local start time, "HH:mm". */
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  monthlyFee: Centavos,
  dropInFee: Centavos,
  entryPolicy: EntryRule,
  createdAt: Instant,
})
export type Group = z.infer<typeof Group>

export const MemberRole = z.enum(['admin', 'member', 'guest'])
export type MemberRole = z.infer<typeof MemberRole>

/** How a member pays: monthly fee, per session, or a hired goalkeeper who is paid. */
export const Billing = z.enum(['monthly', 'dropIn', 'hired'])
export type Billing = z.infer<typeof Billing>

/** Membership carries the role and the group-specific rating seed. */
export const Membership = z.object({
  id: MembershipId,
  groupId: GroupId,
  playerId: PlayerId,
  role: MemberRole,
  billing: Billing,
  /** The admin's own estimate, 1 to 5 in half steps. Seeds newcomers. */
  adminRating: z.number().min(1).max(5).multipleOf(0.5),
  invitedBy: PlayerId.optional(),
  joinedAt: Instant,
})
export type Membership = z.infer<typeof Membership>

/** What an invite link asks of the person who opens it. */
export const InviteRequirement = z.enum(['nothing', 'phone', 'identity'])
export type InviteRequirement = z.infer<typeof InviteRequirement>

/** An invite is an explicit exception to the entry policy: limited and expiring. */
export const Invite = z.object({
  id: InviteId,
  groupId: GroupId,
  /** Set when the link is for one session instead of the group. */
  sessionId: SessionId.optional(),
  requires: InviteRequirement,
  /** `null` is unlimited. */
  maxUses: z.number().int().positive().nullable(),
  uses: z.number().int().min(0),
  expiresAt: Instant,
  createdBy: PlayerId,
})
export type Invite = z.infer<typeof Invite>

export type InviteState = 'open' | 'expired' | 'exhausted'

export function inviteState(
  invite: Pick<Invite, 'maxUses' | 'uses' | 'expiresAt'>,
  now: Instant,
): InviteState {
  if (now >= invite.expiresAt) return 'expired'
  if (invite.maxUses !== null && invite.uses >= invite.maxUses) return 'exhausted'
  return 'open'
}
