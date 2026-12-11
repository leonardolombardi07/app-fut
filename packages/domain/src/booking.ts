import { z } from 'zod'
import {
  BookingId,
  BookingSeriesId,
  CompetitionId,
  CourtId,
  GroupId,
  Instant,
  type MatchId,
  PlayerId,
  SessionId,
  VenueId,
} from './ids'
import { Centavos } from './money'
import { addDays, instantOf, zoned } from './zoned-time'

/*
 * A court held for a span of time (architecture.md section 25).
 *
 * A booking is asked for by a group's organizer and answered by the venue's
 * managers. At a venue nobody claimed there is nobody to answer: a booking
 * there is what the group says it arranged with the place, and stands at once.
 * The venue's managers also hold a court for themselves (maintenance, a
 * private event): a booking with no group.
 *
 * It points at what it is for (a pelada, a championship) and never the other
 * way: a pelada exists without one, as most do.
 */

/** What a court is held for. */
export const BookingPurpose = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('session'), sessionId: SessionId }),
  z.object({ kind: z.literal('competition'), competitionId: CompetitionId }),
  /** Anything else, in a few words if someone said. */
  z.object({ kind: z.literal('other'), note: z.string().trim().min(1).max(80).optional() }),
])
export type BookingPurpose = z.infer<typeof BookingPurpose>

/**
 * `requested` waits for the venue; `confirmed` stands; `declined` is the
 * venue's no; `cancelled` was given up by whoever asked, or taken back by the
 * venue. The first two hold the court.
 */
export const BookingStatus = z.enum(['requested', 'confirmed', 'declined', 'cancelled'])
export type BookingStatus = z.infer<typeof BookingStatus>

/** The shortest and longest a court is held for, and the step times snap to. */
export const bookingStepMinutes = 30
export const minBookingMinutes = 30
export const maxBookingMinutes = 12 * 60

/** The most weeks one request repeats for: half a year of a weekly day. */
export const maxBookingWeeks = 26

export const Booking = z
  .object({
    id: BookingId,
    venueId: VenueId,
    courtId: CourtId,
    startsAt: Instant,
    endsAt: Instant,
    /** Who it is for. Absent: the venue's own hold. */
    groupId: GroupId.optional(),
    purpose: BookingPurpose,
    status: BookingStatus,
    /**
     * What the venue's price list said when it was asked for. `null`: the list
     * did not cover it, so the price is to be agreed. Never a charge: nothing
     * here moves money.
     */
    price: Centavos.nullable(),
    /** Bookings asked for together as a weekly repeat. */
    seriesId: BookingSeriesId.optional(),
    requestedBy: PlayerId,
    requestedAt: Instant,
    /** Who answered or cancelled it, and when. */
    decidedBy: PlayerId.optional(),
    decidedAt: Instant.optional(),
  })
  .refine((booking) => booking.endsAt > booking.startsAt, 'A booking ends after it starts')
export type Booking = z.infer<typeof Booking>

/** Whether a booking keeps others off its court. */
export function holdsCourt(booking: Pick<Booking, 'status'>): boolean {
  return booking.status === 'requested' || booking.status === 'confirmed'
}

/** What is wrong with a span as a booking, if anything. */
export function spanProblem(start: number, end: number): 'short' | 'long' | undefined {
  const minutes = (end - start) / 60_000
  if (minutes < minBookingMinutes) return 'short'
  if (minutes > maxBookingMinutes) return 'long'
  return undefined
}

/** The booking that already holds a court during a span, if any. */
export function bookingClash(
  bookings: readonly Booking[],
  span: { courtId: CourtId; start: number; end: number; ignore?: BookingId },
): Booking | undefined {
  return bookings.find(
    (booking) =>
      booking.courtId === span.courtId &&
      booking.id !== span.ignore &&
      holdsCourt(booking) &&
      Date.parse(booking.startsAt) < span.end &&
      Date.parse(booking.endsAt) > span.start,
  )
}

/**
 * Who may give a booking up or take it back: the venue's managers, the
 * organizers of the group it is for, and whoever asked for it.
 */
export function mayCancelBooking(
  booking: Pick<Booking, 'groupId' | 'requestedBy' | 'status'>,
  actor: { playerId: PlayerId; manages: boolean; adminOf: readonly GroupId[] },
): boolean {
  if (!holdsCourt(booking)) return false
  return (
    actor.manages ||
    booking.requestedBy === actor.playerId ||
    (booking.groupId !== undefined && actor.adminOf.includes(booking.groupId))
  )
}

/**
 * Who sees what a booking costs: the venue's managers and the organizers of
 * the group it is for. A venue's agenda shows everyone that a court is taken
 * and by which group, as its page shows who plays there; never the money.
 */
export function seesBookingPrice(
  booking: Pick<Booking, 'groupId'>,
  actor: { manages: boolean; adminOf: readonly GroupId[] },
): boolean {
  return actor.manages || (booking.groupId !== undefined && actor.adminOf.includes(booking.groupId))
}

/** The same span of the venue's clock, week after week, the first included. */
export function weeklySpans(
  first: { start: number; end: number },
  weeks: number,
  timeZone: string,
): { start: number; end: number }[] {
  const local = zoned(first.start, timeZone)
  const length = first.end - first.start
  return Array.from({ length: Math.min(maxBookingWeeks, Math.max(1, weeks)) }, (_, week) => {
    const start = instantOf(addDays(local.day, week * 7), local.minutes, timeZone)
    return { start, end: start + length }
  })
}

/* -------------------------------- Occupancy -------------------------------- */

/**
 * How long a pelada is taken to last where it does not say (its
 * `durationMinutes` is absent) and no booking says either.
 */
export const sessionBlockMinutes = 90

/** A pelada at the venue, as much as the agenda needs of it. */
export type SessionSpan = {
  sessionId: SessionId
  groupId: GroupId
  /** Absent: the group did not say which court. */
  courtId: CourtId | undefined
  start: number
  /** How long it lasts. Absent: not said, drawn as `sessionBlockMinutes`. */
  minutes: number | undefined
}

/** A championship game at the venue with a time. */
export type GameSpan = {
  matchId: MatchId
  competitionId: CompetitionId
  courtId: CourtId | undefined
  start: number
  end: number
}

/** Something that takes a court, or the venue with no court named, for a span. */
export type Occupied = { courtId: CourtId | undefined; start: number; end: number } & (
  | { kind: 'booking'; booking: Booking }
  /** A pelada nobody booked the court for. */
  | { kind: 'session'; sessionId: SessionId; groupId: GroupId }
  /** A championship game no booking covers. */
  | { kind: 'game'; matchId: MatchId; competitionId: CompetitionId }
)

/** The key of an occupied span, stable across renders. */
export function occupiedKey(item: Occupied): string {
  if (item.kind === 'booking') return `booking:${item.booking.id}`
  return item.kind === 'session' ? `session:${item.sessionId}` : `game:${item.matchId}`
}

/**
 * Everything that takes the venue's courts, in order of time: the bookings
 * that hold one, the peladas with no booking and the championship games no
 * booking covers. What a booking is for is never drawn twice.
 */
export function occupancyOf(input: {
  bookings: readonly Booking[]
  sessions: readonly SessionSpan[]
  games: readonly GameSpan[]
}): Occupied[] {
  const held = input.bookings.filter(holdsCourt)
  const booked = new Set(
    held.flatMap((booking) =>
      booking.purpose.kind === 'session' ? [booking.purpose.sessionId] : [],
    ),
  )
  const spans: Occupied[] = held.map((booking) => ({
    kind: 'booking',
    booking,
    courtId: booking.courtId,
    start: Date.parse(booking.startsAt),
    end: Date.parse(booking.endsAt),
  }))
  for (const session of input.sessions) {
    if (booked.has(session.sessionId)) continue
    spans.push({
      kind: 'session',
      sessionId: session.sessionId,
      groupId: session.groupId,
      courtId: session.courtId,
      start: session.start,
      end: session.start + (session.minutes ?? sessionBlockMinutes) * 60_000,
    })
  }
  for (const game of input.games) {
    const covered = held.some(
      (booking) =>
        booking.purpose.kind === 'competition' &&
        booking.purpose.competitionId === game.competitionId &&
        booking.courtId === game.courtId &&
        Date.parse(booking.startsAt) <= game.start &&
        Date.parse(booking.endsAt) >= game.end,
    )
    if (covered) continue
    spans.push({
      kind: 'game',
      matchId: game.matchId,
      competitionId: game.competitionId,
      courtId: game.courtId,
      start: game.start,
      end: game.end,
    })
  }
  return spans.sort((a, b) => a.start - b.start || occupiedKey(a).localeCompare(occupiedKey(b)))
}

/**
 * Whether a booking and the pelada it is for have come apart: the pelada was
 * moved to another place or to a time outside what was booked. Shown, never
 * fixed by itself: the venue agreed to a span, and only people change it.
 */
export function bookingOutOfStep(
  booking: Pick<Booking, 'venueId' | 'courtId' | 'startsAt' | 'endsAt'>,
  session: { venueId: VenueId; courtId?: CourtId | undefined; startsAt: Instant },
): boolean {
  return (
    session.venueId !== booking.venueId ||
    (session.courtId !== undefined && session.courtId !== booking.courtId) ||
    session.startsAt < booking.startsAt ||
    session.startsAt >= booking.endsAt
  )
}
