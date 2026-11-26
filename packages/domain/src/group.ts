import { z } from 'zod'
import { Attributes } from './attributes'
import {
  CourtId,
  GroupId,
  Instant,
  InviteId,
  MembershipId,
  PlayerId,
  SessionId,
  VenueId,
} from './ids'
import { LedgerSettings, defaultLedgerSettings } from './ledger'
import { TeamSize } from './lineup'
import { Centavos } from './money'
import { Playstyles } from './playstyle'
import { EntryRule } from './trust'

export const GameFormat = z.enum(['futsal', 'society', 'campo'])
export type GameFormat = z.infer<typeof GameFormat>

export const Venue = z.object({
  id: VenueId,
  name: z.string().min(1),
  neighborhood: z.string().min(1),
  city: z.string().min(1),
  courts: z
    .array(
      z.object({
        id: CourtId,
        name: z.string().min(1),
        format: GameFormat,
        /** What the court is usually played with. */
        playersPerTeam: TeamSize.optional(),
      }),
    )
    .min(1),
})
export type Venue = z.infer<typeof Venue>
export type Court = Venue['courts'][number]

/**
 * The mark a group picks for itself, from a fixed set so it looks the same on
 * every device. Neutral names: the apps decide how each is drawn.
 */
export const GroupIcon = z.enum([
  'shield',
  'trophy',
  'star',
  'crown',
  'flame',
  'bolt',
  'ball',
  'goal',
  'flag',
  'swords',
  'rocket',
  'gem',
  'sun',
  'moon',
  'mountain',
  'waves',
  'leaf',
  'anchor',
  'bird',
  'beer',
])
export type GroupIcon = z.infer<typeof GroupIcon>

/** The colour a group picked for its header, as `#rrggbb` in lower case. */
export const GroupColour = z
  .string()
  .regex(/^#[0-9a-f]{6}$/, 'A colour is #rrggbb')
  .brand<'GroupColour'>()
export type GroupColour = z.infer<typeof GroupColour>

/** What a group calls itself: at least two letters, at most 40. */
export const GroupName = z.string().trim().min(2).max(40)

/** The Group is the root: a set of people who play together. */
export const Group = z.object({
  id: GroupId,
  name: z.string().min(1),
  /** Absent: the group's initial. */
  icon: GroupIcon.optional(),
  /** Absent: the header keeps the screen's own surface. */
  colour: GroupColour.optional(),
  format: GameFormat,
  /** Players on court per team, goalkeeper included. The default when the court has none. */
  playersPerTeam: TeamSize,
  venueId: VenueId,
  /** 0 is Sunday. */
  weekday: z.number().int().min(0).max(6),
  /** Local start time, "HH:mm". */
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  monthlyFee: Centavos,
  dropInFee: Centavos,
  entryPolicy: EntryRule,
  /** What members may do and see in the caixa. */
  ledger: LedgerSettings.default(defaultLedgerSettings),
  createdAt: Instant,
})
export type Group = z.infer<typeof Group>

/** A session starts from the court's team size, else the group's. It can then be changed. */
export function defaultTeamSize(
  group: Pick<Group, 'playersPerTeam'>,
  court: Pick<Court, 'playersPerTeam'> | undefined,
): TeamSize {
  return court?.playersPerTeam ?? group.playersPerTeam
}

export const MemberRole = z.enum(['admin', 'member', 'guest'])
export type MemberRole = z.infer<typeof MemberRole>

/** How a member pays: monthly fee, per session, or a hired goalkeeper who is paid. */
export const Billing = z.enum(['monthly', 'dropIn', 'hired'])
export type Billing = z.infer<typeof Billing>

/** Membership carries the role and how the group's organizers see the player. */
export const Membership = z.object({
  id: MembershipId,
  groupId: GroupId,
  playerId: PlayerId,
  role: MemberRole,
  billing: Billing,
  /** The organizers' view of the player in this group. Seeds the rating. */
  attributes: Attributes,
  /** What the organizers say the player is known for here. Absent is none. */
  playstyles: Playstyles.optional(),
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
