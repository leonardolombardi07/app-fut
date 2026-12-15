import { z } from 'zod'
import { type GroupId, type Instant, type OpenCallId, type PlayerId, type SessionId } from './ids'
import { isMinorOn } from './minor'
import type { Player } from './player'

/*
 * How to reach a player outside the app: WhatsApp, a phone call, Instagram.
 * Every channel is the player's own to fill in and to show, each to its own
 * audience. A minor is never asked and never shown, whatever is stored.
 * Values are stored normalized, never as links: links are built here.
 */

/** The ways a player may be reached. */
export const ContactChannel = z.enum(['whatsapp', 'phone', 'instagram'])
export type ContactChannel = z.infer<typeof ContactChannel>

/**
 * Who sees a channel. `groups` is "who plays with me": people in a group of
 * theirs, and the people of a group they are booked to play for, both ways.
 */
export const ContactAudience = z.enum(['nobody', 'groups', 'network'])
export type ContactAudience = z.infer<typeof ContactAudience>

/** A phone as digits with the country code and no plus: "5521987654321". */
export const PhoneDigits = z.string().regex(/^[1-9]\d{9,14}$/)
export type PhoneDigits = z.infer<typeof PhoneDigits>

/** An Instagram handle, lowercase and without the "@". */
export const InstagramHandle = z.string().regex(/^(?!.*\.\.)(?!\.)(?!.*\.$)[a-z0-9._]{1,30}$/)
export type InstagramHandle = z.infer<typeof InstagramHandle>

function entry<Value extends z.ZodType>(value: Value) {
  return z.object({ value, audience: ContactAudience })
}

/** What a player chose to share, channel by channel. An absent channel is not filled in. */
export const PlayerContact = z.object({
  whatsapp: entry(PhoneDigits).optional(),
  phone: entry(PhoneDigits).optional(),
  instagram: entry(InstagramHandle).optional(),
})
export type PlayerContact = z.infer<typeof PlayerContact>

/** One channel as someone may use it. */
export const ContactLink = z.discriminatedUnion('channel', [
  z.object({ channel: z.enum(['whatsapp', 'phone']), value: PhoneDigits, href: z.string() }),
  z.object({ channel: z.literal('instagram'), value: InstagramHandle, href: z.string() }),
])
export type ContactLink = z.infer<typeof ContactLink>

/** The country code assumed for a number typed without one. */
const homeCountry = '55'

/**
 * A typed phone as stored digits, or `undefined` if it cannot be one. A
 * Brazilian number with its area code (10 or 11 digits) gets the country code.
 */
export function parsePhone(typed: string): PhoneDigits | undefined {
  const digits = typed.replace(/\D/g, '').replace(/^00/, '')
  const full =
    !typed.trim().startsWith('+') && /^\d{10,11}$/.test(digits) ? homeCountry + digits : digits
  const parsed = PhoneDigits.safeParse(full)
  return parsed.success ? parsed.data : undefined
}

/** A typed handle, "@name" or a profile link, as a stored handle. */
export function parseInstagram(typed: string): InstagramHandle | undefined {
  const handle = typed
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '')
    .replace(/^@/, '')
    .replace(/[/?#].*$/, '')
    .toLowerCase()
  const parsed = InstagramHandle.safeParse(handle)
  return parsed.success ? parsed.data : undefined
}

/** Where a channel opens: a WhatsApp chat, a call, the Instagram profile. */
export function contactHref(link: Omit<ContactLink, 'href'>): string {
  switch (link.channel) {
    /* wa.me takes the full number in digits, with no plus and no punctuation. */
    case 'whatsapp':
      return `https://wa.me/${link.value}`
    case 'phone':
      return `tel:+${link.value}`
    case 'instagram':
      return `https://instagram.com/${link.value}`
  }
}

/** How a viewer stands to a player, for what they may see of their contact. */
export type ContactRelation = 'self' | 'groups' | 'network'

const order: Record<ContactAudience, number> = { nobody: 0, groups: 1, network: 2 }
const reach: Record<ContactRelation, ContactAudience> = {
  self: 'nobody',
  groups: 'groups',
  network: 'network',
}

/**
 * The channels a viewer may use, in a fixed order. The player sees all of
 * their own; others see a channel only if its audience reaches them. A minor
 * shows nothing to anyone else, even if something was stored.
 */
export function visibleContact(
  player: Pick<Player, 'ageBand' | 'adultFrom'> & { contact?: PlayerContact | undefined },
  relation: ContactRelation,
  at: Instant,
): ContactLink[] {
  const contact = player.contact
  if (contact === undefined) return []
  if (relation !== 'self' && isMinorOn(player, at)) return []
  function shown(audience: ContactAudience): boolean {
    return (
      relation === 'self' || (audience !== 'nobody' && order[audience] >= order[reach[relation]])
    )
  }
  const links: ContactLink[] = []
  for (const channel of ['whatsapp', 'phone'] as const) {
    const row = contact[channel]
    if (row !== undefined && shown(row.audience)) {
      links.push({ channel, value: row.value, href: contactHref({ channel, value: row.value }) })
    }
  }
  if (contact.instagram !== undefined && shown(contact.instagram.audience)) {
    const value = contact.instagram.value
    links.push({ channel: 'instagram', value, href: contactHref({ channel: 'instagram', value }) })
  }
  return links
}

/**
 * The stored channels a viewer may read, as stored (the read rules cut a row
 * with it, `read-rules.ts`): the same channels `visibleContact` shows, or
 * nothing when none reaches them.
 */
export function contactAsSeen(
  player: Pick<Player, 'ageBand' | 'adultFrom'> & { contact?: PlayerContact | undefined },
  relation: ContactRelation,
  at: Instant,
): PlayerContact | undefined {
  const contact = player.contact
  if (contact === undefined || relation === 'self') return contact
  if (isMinorOn(player, at)) return undefined
  const kept: PlayerContact = {}
  for (const channel of ContactChannel.options) {
    const row = contact[channel]
    if (
      row !== undefined &&
      row.audience !== 'nobody' &&
      order[row.audience] >= order[reach[relation]]
    ) {
      Object.assign(kept, { [channel]: row })
    }
  }
  return Object.keys(kept).length === 0 ? undefined : kept
}

/**
 * Whether two people "play together" for contact: they share a group, or one
 * is booked to play a session of a group the other is in.
 */
export function contactRelation(input: {
  viewerId: PlayerId
  playerId: PlayerId
  /** Groups each one is a member of. */
  groupsOf: (playerId: PlayerId) => ReadonlySet<GroupId>
  /** Groups each one is booked to play for through a call. */
  bookedWith: (playerId: PlayerId) => ReadonlySet<GroupId>
}): ContactRelation {
  const { viewerId, playerId } = input
  if (viewerId === playerId) return 'self'
  const viewerGroups = input.groupsOf(viewerId)
  const playerGroups = input.groupsOf(playerId)
  for (const group of playerGroups) if (viewerGroups.has(group)) return 'groups'
  for (const group of input.bookedWith(playerId)) if (viewerGroups.has(group)) return 'groups'
  for (const group of input.bookedWith(viewerId)) if (playerGroups.has(group)) return 'groups'
  return 'network'
}

/** What `contactRelation` asks of each person, built once from the rows. */
export type ContactLookups = {
  groupsOf: (playerId: PlayerId) => ReadonlySet<GroupId>
  bookedWith: (playerId: PlayerId) => ReadonlySet<GroupId>
}

/**
 * The two lookups `contactRelation` takes, from the rows that decide them. A
 * membership puts someone in its group. A booking counts only while it holds:
 * set through a call (`booked`), answered "in", for a pelada scheduled or
 * being played, so a past one never opens contact for good. Pass the rows of
 * the people asked about; the rest are ignored.
 */
export function contactLookups(rows: {
  memberships: readonly { playerId: PlayerId; groupId: GroupId }[]
  attendances: readonly {
    playerId: PlayerId
    sessionId: SessionId
    answer: string
    booked?: OpenCallId | undefined
  }[]
  sessions: readonly { id: SessionId; groupId: GroupId; status: string }[]
}): ContactLookups {
  const groupOfSession = new Map<SessionId, GroupId>()
  for (const session of rows.sessions) {
    if (session.status === 'scheduled' || session.status === 'live') {
      groupOfSession.set(session.id, session.groupId)
    }
  }
  const groups = new Map<PlayerId, Set<GroupId>>()
  const booked = new Map<PlayerId, Set<GroupId>>()
  function add(map: Map<PlayerId, Set<GroupId>>, playerId: PlayerId, groupId: GroupId) {
    const set = map.get(playerId) ?? new Set<GroupId>()
    set.add(groupId)
    map.set(playerId, set)
  }
  for (const row of rows.memberships) add(groups, row.playerId, row.groupId)
  for (const row of rows.attendances) {
    const groupId = groupOfSession.get(row.sessionId)
    if (row.booked !== undefined && row.answer === 'in' && groupId !== undefined) {
      add(booked, row.playerId, groupId)
    }
  }
  const none: ReadonlySet<GroupId> = new Set()
  return {
    groupsOf: (playerId) => groups.get(playerId) ?? none,
    bookedWith: (playerId) => booked.get(playerId) ?? none,
  }
}

/** "+55 (21) 98765-4321" for a Brazilian number, else "+<digits>". */
export function formatPhone(digits: PhoneDigits): string {
  const brazil = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(digits)
  if (brazil) return `+55 (${brazil[1] ?? ''}) ${brazil[2] ?? ''}-${brazil[3] ?? ''}`
  return `+${digits}`
}
