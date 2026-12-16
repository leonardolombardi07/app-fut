import { z } from 'zod'
import { GameFormat } from './game-format'
import { type Group } from './group'
import {
  ClockTime,
  ClubId,
  CourtId,
  Instant,
  PlayerId,
  RateId,
  StaffId,
  VenueChangeId,
  VenueId,
  PersonId,
} from './ids'
import { TeamSize } from './lineup'
import { Centavos } from './money'
import { isKnownTimeZone, zoned } from './zoned-time'

/*
 * A venue is shared: every group that plays there sees the same page. Until a
 * club claims it, the admins of the groups that usually play there keep it up
 * to date, and every edit is logged with who made it. Once claimed, only the
 * club's managers edit it, and they answer the bookings asked of it
 * (architecture.md section 25).
 */

export { GameFormat }

/** How many play per side on a court of a format, goalkeeper included, when nobody says otherwise. */
export const formatTeamSize: Record<GameFormat, TeamSize> = { futsal: 5, society: 7, campo: 11 }

export const Surface = z.enum(['syntheticGrass', 'naturalGrass', 'hardwood', 'concrete'])
export type Surface = z.infer<typeof Surface>

/**
 * A court says how football is played on it: its format and how many a side.
 * A group and a pelada read both from here (`play.ts`), never storing a format.
 * A pelada keeps its own team size, copied from the court when scheduled; a
 * championship keeps the format and team size it was created with.
 */
export const Court = z.object({
  id: CourtId,
  name: z.string().trim().min(1).max(40),
  format: GameFormat,
  /** Players per team there, goalkeeper included. Absent: the format's usual size (`formatTeamSize`). */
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

/**
 * A venue's contact as a command sends it: its website a web address only
 * (`http` or `https`), since an email, an agent or another app reads the field
 * as a link. The stored schema stays wider, so a row written before still reads.
 */
export const SentVenueContact = VenueContact.extend({
  website: z.url({ protocol: /^https?$/ }).optional(),
})

/** Where the venue is on the map: an address found, or a pin put by hand. */
export const GeoPoint = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
})
export type GeoPoint = z.infer<typeof GeoPoint>

export const StaffRole = z.enum(['manager', 'reception', 'referee', 'maintenance', 'bar', 'other'])
export type StaffRole = z.infer<typeof StaffRole>

/**
 * Someone who works at the venue, as its page lists them: who to call about
 * what. Not an account: a manager with an account is on the club.
 */
export const VenueStaff = z.object({
  id: StaffId,
  name: z.string().trim().min(2).max(60),
  role: StaffRole,
  /** Digits only, with the country code. Shown to whoever is signed in. */
  phone: VenueContact.shape.phone,
  whatsapp: z.boolean().optional(),
})
export type VenueStaff = z.infer<typeof VenueStaff>

/**
 * One line of the price list: what an hour costs on these weekdays between
 * these times. An `until` at or before `from` runs into the next morning, as
 * opening hours do. Without a court it is the price of every court; a court's
 * own line wins over it.
 */
export const CourtRate = z.object({
  id: RateId,
  courtId: CourtId.optional(),
  /** 0 is Sunday. */
  weekdays: z
    .array(z.number().int().min(0).max(6))
    .min(1)
    .max(7)
    .refine((days) => new Set(days).size === days.length, 'A weekday is listed once'),
  from: ClockTime,
  until: ClockTime,
  hourly: Centavos.refine((value) => value >= 0, 'A price is not negative'),
})
export type CourtRate = z.infer<typeof CourtRate>

export const maxStaff = 40
export const maxRates = 60

/** The business that runs a venue. Its managers are accounts; they edit its venues and answer bookings. */
export const Club = z.object({
  id: ClubId,
  name: z.string().trim().min(2).max(60),
  /** Never empty: a club nobody manages could not be given back. */
  managers: z.tuple([PersonId], PersonId),
})
export type Club = z.infer<typeof Club>

/** Whether a club runs the venue's page. */
const VenueClaim = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('unclaimed') }),
  z.object({ kind: z.literal('claimed'), clubId: ClubId, claimedAt: Instant }),
])
type VenueClaim = z.infer<typeof VenueClaim>

export const VenueName = z.string().trim().min(2).max(60)

/** More courts than any one place has: a list a person can still read. */
export const maxCourts = 30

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
  courts: z.array(Court).min(1).max(maxCourts),
  hours: OpeningHours.default([]),
  amenities: z.array(Amenity).default([]),
  contact: VenueContact.default({}),
  claim: VenueClaim.default({ kind: 'unclaimed' }),
  /** Who put it in the app. Absent: not recorded. */
  addedBy: PersonId.optional(),
  /** Absent: nobody put the pin on the map yet. */
  location: GeoPoint.optional(),
  staff: z.array(VenueStaff).max(maxStaff).default([]),
  /** The price list. Empty: prices are not known, never "free". */
  rates: z.array(CourtRate).max(maxRates).default([]),
})
export type Venue = z.infer<typeof Venue>

/** A time zone a venue may be set to: one the runtime knows, so every clock can read it. */
export const VenueTimeZone = z
  .string()
  .min(3)
  .max(60)
  .refine(isKnownTimeZone, { message: 'Not a known time zone' })

/** What a logged venue edit was about. */
export const VenueChangeKind = z.enum([
  'created',
  'details',
  'hours',
  'amenities',
  'contact',
  'court',
  'courtRemoved',
  'location',
  'staff',
  'pricing',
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
  return (group.slots ?? []).some((slot) => slot.venueId === venueId)
}

/** Whether someone manages the venue: it is claimed, and they manage its club. */
export function managesVenue(
  venue: Pick<Venue, 'claim'>,
  managerOf: readonly Pick<Club, 'id'>[],
): boolean {
  const { claim } = venue
  return claim.kind === 'claimed' && managerOf.some((club) => club.id === claim.clubId)
}

/**
 * Who may edit a venue: its club's managers once claimed, and nobody else;
 * until then whoever put it in the app and the admins of a group that usually
 * plays there. `adminOf` is the groups the person is an admin of, `managerOf`
 * the clubs they manage.
 */
export function mayEditVenue(
  venue: Pick<Venue, 'id' | 'claim' | 'addedBy'>,
  person: PersonId,
  adminOf: readonly Pick<Group, 'slots'>[],
  managerOf: readonly Pick<Club, 'id'>[],
): boolean {
  if (venue.claim.kind === 'claimed') return managesVenue(venue, managerOf)
  return venue.addedBy === person || adminOf.some((group) => playsAt(group, venue.id))
}

/** The span for a weekday, if the hours say. */
export function openingOn(hours: OpeningHours, weekday: number): OpeningSpan | undefined {
  return hours.find((span) => span.weekday === weekday)
}

/* --------------------------------- Prices ---------------------------------- */

const dayMinutes = 24 * 60

function minutesOf(time: ClockTime): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
}

/** Whether a line of the price list covers a minute of a weekday. */
function covers(rate: CourtRate, weekday: number, minute: number): boolean {
  const from = minutesOf(rate.from)
  const until = minutesOf(rate.until)
  if (until > from) return rate.weekdays.includes(weekday) && minute >= from && minute < until
  /* Past midnight: the evening of a listed weekday, and the morning after it. */
  if (minute >= from) return rate.weekdays.includes(weekday)
  return minute < until && rate.weekdays.includes((weekday + 6) % 7)
}

/** The line that prices a court at a minute of a weekday: the court's own first, in list order. */
function rateAt(
  rates: readonly CourtRate[],
  courtId: CourtId,
  weekday: number,
  minute: number,
): CourtRate | undefined {
  const matching = rates.filter((rate) => covers(rate, weekday, minute))
  return (
    matching.find((rate) => rate.courtId === courtId) ??
    matching.find((rate) => rate.courtId === undefined)
  )
}

/**
 * What a span on a court costs by the price list, each minute at its own
 * line's price. `null` when any part of it has no line: the price is then to
 * be agreed, never guessed and never zero.
 */
export function priceOf(
  venue: Pick<Venue, 'rates' | 'timeZone'>,
  courtId: CourtId,
  start: number,
  end: number,
): Centavos | null {
  if (venue.rates.length === 0 || end <= start) return null
  const local = zoned(start, venue.timeZone)
  const minutes = Math.round((end - start) / 60_000)
  /* Sixtieths of a centavo, so an hour at any price adds up exactly. */
  let total = 0
  for (let step = 0; step < minutes; step += 1) {
    const minute = local.minutes + step
    const weekday = (local.weekday + Math.floor(minute / dayMinutes)) % 7
    const rate = rateAt(venue.rates, courtId, weekday, minute % dayMinutes)
    if (rate === undefined) return null
    total += rate.hourly
  }
  return Centavos.parse(Math.round(total / 60))
}
