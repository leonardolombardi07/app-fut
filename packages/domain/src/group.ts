import { z } from 'zod'
import { Attributes } from './attributes'
import { OrganizerCount } from './best-of'
import {
  ClockTime,
  CourtId,
  GroupId,
  Instant,
  InviteId,
  MediaFileId,
  MembershipId,
  PlayerId,
  SessionId,
  SlotId,
  VenueId,
} from './ids'
import { LedgerSettings, defaultLedgerSettings } from './ledger'
import { Billing, MemberRole } from './player-standing'
import { Centavos } from './money'
import { RotationRules } from './rotation-rules'
import { Playstyles } from './playstyle'
import { maxSessionHours } from './session'
import { TeamSize } from './team-size'
import { EntryRule } from './trust'
import { defaultTimeZone, isKnownTimeZone } from './zoned-time'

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

/**
 * What the group is called where there is no room for its name, as under its
 * tab in a phone's bar: "Quinta" for "Pelada de Quinta". Ten letters is what
 * fits there without being cut.
 */
export const GroupShortName = z.string().trim().min(2).max(10)

/** How long a usual day lasts, in minutes: a quarter of an hour up to the longest a day may be. */
export const SlotMinutes = z
  .number()
  .int()
  .min(15)
  .max(maxSessionHours * 60)
export type SlotMinutes = z.infer<typeof SlotMinutes>

/** What a new usual day lasts until someone says otherwise: an hour and a half. */
export const defaultSlotMinutes: SlotMinutes = 90

/**
 * One of the group's usual days: a weekday, a start and a length at a venue,
 * on a court if always the same. Each pelada scheduled from it copies these and
 * may differ (architecture.md section 21, "Usual days").
 */
export const UsualSlot = z.object({
  id: SlotId,
  /** 0 is Sunday. */
  weekday: z.number().int().min(0).max(6),
  /** Local start time at the venue. */
  startTime: ClockTime,
  /**
   * How long the day lasts. Optional only because rows written before it was
   * known have none: read it with `slotMinutes`.
   */
  durationMinutes: SlotMinutes.optional(),
  venueId: VenueId,
  courtId: CourtId.optional(),
  /**
   * How many a side this group plays that day when it is not what the court
   * says (a society court played five a side). Absent: the court's own
   * (`slotPlay` in `play.ts`).
   */
  playersPerTeam: TeamSize.optional(),
})
export type UsualSlot = z.infer<typeof UsualSlot>

/** At least one, typed so: the first is the main one. */
export const UsualSlots = z
  .tuple([UsualSlot], UsualSlot)
  .refine((slots) => slots.length <= 14, 'At most 14 usual slots')
  .refine((slots) => new Set(slots.map((slot) => slot.id)).size === slots.length, 'Unique ids')
export type UsualSlots = z.infer<typeof UsualSlots>

/**
 * What a goalkeeper hired from outside the group reads of the pelada they were
 * hired for (owner, 2026-12-10). `job`, the default: their job alone (when,
 * where, the fee, the organizers' contact). `day`: that pelada's tabs too, its
 * overview, matches, teams and the day's numbers; never its money, the group's
 * other peladas or its assessments (architecture.md section 10, "Who reads what").
 */
export const KeeperView = z.enum(['job', 'day'])
export type KeeperView = z.infer<typeof KeeperView>

/**
 * The Group is the root: a set of people who play together. It has no format
 * of its own: that is a fact of the court it plays on, read through
 * `groupPlay` (`play.ts`). A usual day may say how many a side it plays,
 * over the court's own number.
 */
export const Group = z.object({
  id: GroupId,
  name: z.string().min(1),
  /** Absent: the name itself, cut where it does not fit. Read it with `shortNameOf`. */
  shortName: GroupShortName.optional(),
  /** Absent: the group's initial. */
  icon: GroupIcon.optional(),
  /**
   * A picture for the group, shown over its icon: a square the device cropped,
   * kept as one of the group's own media files. Not on `createGroup`: a file
   * needs its group to exist first.
   */
  avatar: MediaFileId.optional(),
  /** Absent: the header keeps the screen's own surface. */
  colour: GroupColour.optional(),
  /**
   * How the group usually decides its next match. Absent: `defaultRotationRules`.
   * Read only through `rotationRulesOf`.
   */
  rotation: RotationRules.optional(),
  /**
   * When and where the group usually plays, first the main one. A group that
   * plays twice a week, or at two venues, has two. Always stored; absent on a
   * group's face (`groupAsRead`): usual days are its members' (the owner,
   * 2026-12-11). Read through `mainSlot` and `usualVenueIds`.
   */
  slots: UsualSlots.optional(),
  monthlyFee: Centavos,
  dropInFee: Centavos,
  entryPolicy: EntryRule,
  /** What members may do and see in the caixa. */
  ledger: LedgerSettings.default(defaultLedgerSettings),
  /** Absent: `job`. Read only through `keeperViewOf`. */
  keeperView: KeeperView.optional(),
  /**
   * The IANA time zone the group's days are kept in: its caixa's days and
   * months, its schedules, calendars and statistics, and the clock its times
   * are shown on. Absent: `defaultTimeZone`. Read only through `groupTimeZone`.
   */
  timeZone: z.string().min(3).max(60).optional(),
  /**
   * How many organizers the group has had, oldest first: a line each time the
   * number changes, so a ranked vote is counted with the organizers it had
   * when it closed (decision 68, `voicesAt`). Written by the server alone and
   * read by nobody (`groupAsRead`). Absent before the release that writes it.
   * Row shape 14.
   */
  organizers: z.array(OrganizerCount).optional(),
  createdAt: Instant,
})
export type Group = z.infer<typeof Group>

/** The zone the group's days are kept in (`Group.timeZone`). */
export function groupTimeZone(group: Pick<Group, 'timeZone'> | undefined): string {
  return group?.timeZone ?? defaultTimeZone
}

/** A time zone a group may be set to: one the runtime knows, so every clock can read it. */
export const GroupTimeZone = z
  .string()
  .min(3)
  .max(60)
  .refine(isKnownTimeZone, { message: 'Not a known time zone' })

/** What a goalkeeper hired from outside reads of their pelada (`KeeperView`). */
export function keeperViewOf(group: Pick<Group, 'keeperView'>): KeeperView {
  return group.keeperView ?? 'job'
}

/** The group's name for a tight spot: its short name, or its name when it has none. */
export function shortNameOf(group: Pick<Group, 'name' | 'shortName'>): string {
  return group.shortName ?? group.name
}

/** How long a usual day lasts: its own length, else the default. */
export function slotMinutes(slot: Pick<UsualSlot, 'durationMinutes'>): SlotMinutes {
  return slot.durationMinutes ?? defaultSlotMinutes
}

/** The group's main usual day: the first. None on a face, which goes without its usual days. */
export function mainSlot(group: Pick<Group, 'slots'>): UsualSlot | undefined {
  return group.slots?.[0]
}

/** The venues the group usually plays at, main first, each once; none on a face. */
export function usualVenueIds(group: Pick<Group, 'slots'>): VenueId[] {
  return [...new Set((group.slots ?? []).map((slot) => slot.venueId))]
}

/** What an organizer may mark, in the order the screens offer it. */
/*
 * Kept in `player-standing.ts`, a leaf module, so `player.ts` can read a
 * Player's standing without a cycle through this module's imports.
 */
export { Billing, MemberRole, PlayerStanding } from './player-standing'

export const markedBillings = [
  'unset',
  'monthly',
  'dropIn',
  'hired',
] as const satisfies readonly Billing[]

/** How a member pays. Kept as the one reader while the release before still read `dropIn` as not set. */
export function billingOf(membership: Pick<Membership, 'billing'>): Billing {
  return membership.billing
}

/** What is stored for a billing asked for: itself, now that `unset` is stored (see `Billing`). */
export function storedBilling(billing: Billing): Billing {
  return billing
}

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

/**
 * A membership taken out of a group (`removeMember`), kept so `restoreMember`
 * can put it back exactly as it was.
 */
export const ArchivedMembership = Membership.extend({
  /**
   * When the person left the group: `removeMember` sets it, and `restoreMember`
   * drops it with the rest of the archive. Only `removeMember` ends a
   * membership: nobody leaves a group by themself, `deleteGroup` hides the
   * group with its memberships in place (`restoreGroup` brings them back), and
   * claiming a profile keeps its memberships.
   *
   * Only the person themself reads their archived memberships, as the groups
   * they left with their dates (`careerOutside`), never the rows.
   *
   * A departure with no `leftAt` (every one before that release) is bounded by
   * the person's last answered day in that group: a read about their time
   * there uses `leftAt` when present, and that day otherwise.
   */
  leftAt: Instant.optional(),
})
export type ArchivedMembership = z.infer<typeof ArchivedMembership>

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

/**
 * Random bytes in an invite's code: two lowercase hex characters each. 128
 * bits, so no account can find an open link by guessing, however many it
 * tries. Codes of 4 bytes, minted before, stay valid until they expire; the
 * API accepts a code of any length, so an older web build that still mints
 * those keeps working (docs/roadmap.md, longer invite codes).
 */
export const inviteCodeBytes = 16

/**
 * Codes a caller may send beside its first, drawn the same way: the invite
 * takes the first one free, so a clash is redrawn instead of refused (C24.4).
 * Eight draws all taken is beyond any number of invites we hold.
 */
export const inviteCodeSpares = 7

/**
 * An invite's code, which is its id and the public slug of its link. Its own
 * random bytes, never a piece of another id: the start of a time-ordered id is
 * the clock, shared by every id made in the same minute and easy to guess. The
 * caller brings `inviteCodeBytes` bytes from a cryptographic source.
 */
export function inviteCodeFrom(random: readonly number[]): InviteId {
  let code = ''
  for (let index = 0; index < inviteCodeBytes; index++) {
    code += (Math.trunc(random[index] ?? 0) & 0xff).toString(16).padStart(2, '0')
  }
  return InviteId.parse(code)
}

export type InviteState = 'open' | 'expired' | 'exhausted'

export function inviteState(
  invite: Pick<Invite, 'maxUses' | 'uses' | 'expiresAt'>,
  now: Instant,
): InviteState {
  if (now >= invite.expiresAt) return 'expired'
  if (invite.maxUses !== null && invite.uses >= invite.maxUses) return 'exhausted'
  return 'open'
}
