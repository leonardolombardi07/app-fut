import { z } from 'zod'
import { GameFormat, type Group } from './group'
import { ClockTime, ClubId, CourtId, Instant, PlayerId, VenueChangeId, VenueId } from './ids'
import { TeamSize } from './lineup'

/*
 * A venue is shared: every group that plays there sees the same page. Until a
 * club claims it, the admins of the groups that usually play there keep it up
 * to date, and every edit is logged with who made it. Once claimed, only the
 * club edits it (the club side is not built yet).
 */

export const Surface = z.enum(['syntheticGrass', 'naturalGrass', 'hardwood', 'concrete'])
export type Surface = z.infer<typeof Surface>

export const Court = z.object({
  id: CourtId,
  name: z.string().trim().min(1).max(40),
  format: GameFormat,
  /** What the court is usually played with. */
  playersPerTeam: TeamSize.optional(),
  /** Absent: not known. */
  surface: Surface.optional(),
  /** Absent: not known. */
  covered: z.boolean().optional(),
})
export type Court = z.infer<typeof Court>

/**
 * When the venue is open on one weekday. A closing time at or before the
 * opening time means the next morning: "18:00" to "01:00".
 */
export const OpeningSpan = z.object({
  /** 0 is Sunday. */
  weekday: z.number().int().min(0).max(6),
  opens: ClockTime,
  closes: ClockTime,
})
export type OpeningSpan = z.infer<typeof OpeningSpan>

/** At most one span per weekday, in weekday order. An empty list is "not known", never "closed". */
export const OpeningHours = z
  .array(OpeningSpan)
  .max(7)
  .refine(
    (spans) => new Set(spans.map((span) => span.weekday)).size === spans.length,
    'One span per weekday',
  )
export type OpeningHours = z.infer<typeof OpeningHours>

export const Amenity = z.enum([
  'parking',
  'changingRooms',
  'showers',
  'lighting',
  'bar',
  'barbecue',
  'accessible',
])
export type Amenity = z.infer<typeof Amenity>

/** How to reach the venue. Every field is optional: most are not known at first. */
export const VenueContact = z.object({
  /** Digits only, with the country code: "5521999990000". */
  phone: z
    .string()
    .regex(/^\d{10,15}$/)
    .optional(),
  /** Reached on WhatsApp at the same number. */
  whatsapp: z.boolean().optional(),
  /** The handle without "@". */
  instagram: z
    .string()
    .regex(/^[A-Za-z0-9._]{1,30}$/)
    .optional(),
  website: z.url().optional(),
})
export type VenueContact = z.infer<typeof VenueContact>

/** Whether a club runs the venue's page. */
export const VenueClaim = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('unclaimed') }),
  z.object({ kind: z.literal('claimed'), clubId: ClubId, claimedAt: Instant }),
])
export type VenueClaim = z.infer<typeof VenueClaim>

export const VenueName = z.string().trim().min(2).max(60)

export const Venue = z.object({
  id: VenueId,
  name: VenueName,
  neighborhood: z.string().trim().min(1).max(60),
  city: z.string().trim().min(1).max(60),
  /** Street and number. Absent: not known. */
  address: z.string().trim().min(3).max(120).optional(),
  /** The Google Maps place id, when the venue was picked from Maps. */
  placeId: z.string().min(1).optional(),
  /** IANA time zone: times at the venue are its wall-clock times. */
  timeZone: z.string().min(3).max(60).default('America/Sao_Paulo'),
  courts: z.array(Court).min(1),
  hours: OpeningHours.default([]),
  amenities: z.array(Amenity).default([]),
  contact: VenueContact.default({}),
  claim: VenueClaim.default({ kind: 'unclaimed' }),
})
export type Venue = z.infer<typeof Venue>

/** What a logged venue edit was about. */
export const VenueChangeKind = z.enum([
  'created',
  'details',
  'hours',
  'amenities',
  'contact',
  'court',
  'courtRemoved',
])
export type VenueChangeKind = z.infer<typeof VenueChangeKind>

/** Append-only: who changed a shared venue, and what part of it. */
export const VenueChange = z.object({
  id: VenueChangeId,
  venueId: VenueId,
  by: PlayerId,
  at: Instant,
  kind: VenueChangeKind,
  /** The court, for court edits. */
  courtId: CourtId.optional(),
})
export type VenueChange = z.infer<typeof VenueChange>

/** Whether a group usually plays at the venue. */
export function playsAt(group: Pick<Group, 'slots'>, venueId: VenueId): boolean {
  return group.slots.some((slot) => slot.venueId === venueId)
}

/**
 * Who may edit a venue: nobody but its club once claimed; until then the
 * admins of a group that usually plays there. `adminOf` is the groups the
 * person is an admin of.
 */
export function mayEditVenue(
  venue: Pick<Venue, 'id' | 'claim'>,
  adminOf: readonly Pick<Group, 'slots'>[],
): boolean {
  return venue.claim.kind === 'unclaimed' && adminOf.some((group) => playsAt(group, venue.id))
}

/** The span for a weekday, if the hours say. */
export function openingOn(hours: OpeningHours, weekday: number): OpeningSpan | undefined {
  return hours.find((span) => span.weekday === weekday)
}
