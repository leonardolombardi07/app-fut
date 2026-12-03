import {
  type Booking,
  type BookingPurpose,
  Instant,
  type MediaFile,
  type Venue,
  type VenueMedia,
  addDays,
  instantOf,
  priceOf,
  zoned,
} from '@repo/domain'
import { type z } from 'zod'
import { macacosIds } from './ids'

/*
 * What is on the agenda of the seeded venues, and the claimed venue's own
 * photos. Every date derives from `now`, in the venue's own clock, so the
 * week on screen always has something in it. All of it is invented.
 */

type Rows = {
  bookings: z.input<typeof Booking>[]
  venueMedia: z.input<typeof VenueMedia>[]
  mediaFiles: z.input<typeof MediaFile>[]
}

/** Each drawn scene (`apps/web/public/seed-media/media-seed-venue-N.jpg`) and its size. Not real photos. */
const scenes = [
  { width: 1600, height: 900, size: 75_120, caption: 'O clube visto de cima' },
  { width: 1600, height: 900, size: 66_194, caption: 'Campo 1 com a iluminação ligada' },
  { width: 1600, height: 900, size: 52_056, caption: 'Campo 2, coberto' },
  { width: 1200, height: 1200, size: 47_992, caption: 'Bar e churrasqueira' },
] as const

function iso(time: number): string {
  return Instant.parse(new Date(time).toISOString())
}

function minutesOf(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
}

export function createVenueSeed(input: {
  now: number
  venues: readonly Venue[]
  /** Who asks for the invented groups, and who answers for the claimed venue. */
  organizer: string
  manager: string
  groups: { thursday: string; sunday: string; macacos: string }
  /** The next pelada of the Thursday group: its court is booked for it. */
  nextSession: { id: string; venueId: string; courtId?: string | undefined; startsAt: string }
}): Rows {
  const rows: Rows = { bookings: [], venueMedia: [], mediaFiles: [] }
  const macacos = input.venues.find((venue) => venue.id === macacosIds.venue)
  const asked = iso(input.now - 3 * 24 * 60 * 60 * 1000)

  function book(
    venue: Venue,
    id: string,
    place: { court: string; day: string; from: string; until: string },
    booking: {
      groupId?: string
      purpose: z.input<typeof BookingPurpose>
      status: Booking['status']
      by: string
      seriesId?: string
    },
  ): void {
    const start = instantOf(place.day, minutesOf(place.from), venue.timeZone)
    const end = instantOf(place.day, minutesOf(place.until), venue.timeZone)
    const court = venue.courts.find((row) => row.id === place.court)
    if (!court) return
    const answered = booking.status !== 'requested' && venue.claim.kind === 'claimed'
    rows.bookings.push({
      id,
      venueId: venue.id,
      courtId: court.id,
      startsAt: iso(start),
      endsAt: iso(end),
      ...(booking.groupId === undefined ? {} : { groupId: booking.groupId }),
      purpose: booking.purpose,
      status: booking.status,
      price: priceOf(venue, court.id, start, end),
      ...(booking.seriesId === undefined ? {} : { seriesId: booking.seriesId }),
      requestedBy: booking.by,
      requestedAt: asked,
      ...(answered ? { decidedBy: input.manager, decidedAt: asked } : {}),
    })
  }

  if (macacos) {
    const today = zoned(input.now, macacos.timeZone)
    /** The first day from today on that falls on a weekday. */
    function next(weekday: number): string {
      return addDays(today.day, (weekday - today.weekday + 7) % 7)
    }
    const { court, secondCourt } = macacosIds

    /* The group's own day, held week after week, and last week's. */
    for (let week = -1; week < 6; week += 1) {
      book(
        macacos,
        `booking-macacos-sunday-${String(week + 1)}`,
        { court, day: addDays(next(0), week * 7), from: '17:30', until: '19:30' },
        {
          groupId: input.groups.macacos,
          purpose: { kind: 'other', note: 'Pelada de domingo' },
          status: 'confirmed',
          by: input.manager,
          seriesId: 'series-macacos-sunday',
        },
      )
    }
    /* The venue's own holds: a football school on the small court, and the lawn. */
    for (const weekday of [2, 4]) {
      for (let week = 0; week < 4; week += 1) {
        book(
          macacos,
          `booking-macacos-school-${String(weekday)}-${String(week)}`,
          {
            court: secondCourt,
            day: addDays(next(weekday), week * 7),
            from: '16:00',
            until: '18:00',
          },
          {
            purpose: { kind: 'other', note: 'Escolinha' },
            status: 'confirmed',
            by: input.manager,
            seriesId: `series-macacos-school-${String(weekday)}`,
          },
        )
      }
    }
    book(
      macacos,
      'booking-macacos-lawn',
      { court, day: next(3), from: '08:00', until: '11:00' },
      {
        purpose: { kind: 'other', note: 'Manutenção do gramado' },
        status: 'confirmed',
        by: input.manager,
      },
    )
    /* Other groups: one confirmed, two waiting for the venue's answer. */
    book(
      macacos,
      'booking-macacos-friday',
      { court, day: next(5), from: '20:00', until: '21:30' },
      {
        groupId: input.groups.sunday,
        purpose: { kind: 'other' },
        status: 'confirmed',
        by: input.organizer,
      },
    )
    book(
      macacos,
      'booking-macacos-request',
      { court: secondCourt, day: next(6), from: '10:00', until: '11:30' },
      {
        groupId: input.groups.thursday,
        purpose: { kind: 'other', note: 'Amistoso' },
        status: 'requested',
        by: input.organizer,
      },
    )
    book(
      macacos,
      'booking-macacos-request-2',
      { court, day: addDays(next(1), 7), from: '19:00', until: '20:00' },
      {
        groupId: input.groups.thursday,
        purpose: { kind: 'other' },
        status: 'requested',
        by: input.organizer,
      },
    )

    scenes.forEach((scene, index) => {
      const number = String(index + 1)
      const fileId = `media-seed-venue-${number}`
      const added = iso(input.now - (20 - index) * 24 * 60 * 60 * 1000)
      rows.mediaFiles.push({
        id: fileId,
        owner: { kind: 'venue', venueId: macacos.id },
        contentType: 'image/jpeg',
        size: scene.size,
        uploadedBy: input.manager,
        at: added,
      })
      rows.venueMedia.push({
        id: `venue-media-${number}`,
        venueId: macacos.id,
        ...(index === 1 ? { courtId: court } : index === 2 ? { courtId: secondCourt } : {}),
        source: { kind: 'image', fileId, width: scene.width, height: scene.height },
        caption: scene.caption,
        addedBy: input.manager,
        addedAt: added,
      })
    })
  }

  /* An unclaimed venue: the group writes down what it arranged, and it stands. */
  const venue = input.venues.find((row) => row.id === input.nextSession.venueId)
  const courtId = input.nextSession.courtId ?? venue?.courts[0]?.id
  if (venue && courtId !== undefined) {
    const start = zoned(Date.parse(input.nextSession.startsAt), venue.timeZone)
    book(
      venue,
      'booking-next-session',
      {
        court: courtId,
        day: start.day,
        from: `${String(Math.floor(start.minutes / 60)).padStart(2, '0')}:${String(start.minutes % 60).padStart(2, '0')}`,
        until: '23:00',
      },
      {
        groupId: input.groups.thursday,
        purpose: { kind: 'session', sessionId: input.nextSession.id },
        status: 'confirmed',
        by: input.organizer,
      },
    )
  }
  return rows
}
