import { type Court, type CourtId, type SlotId, type Venue, type VenueId } from '@repo/domain'
import { newSlotId } from '@/lib/data'
import { type Weekday } from '@/lib/weekday'

/*
 * A group being made. It has no list of places of its own: its places are the
 * venues of its usual days (`usualVenueIds`). The form still asks for the
 * places first, so here they are a list, and a place is kept only once a day
 * is at it.
 */

/** A usual day before the group exists. The time is as typed, checked on sending. */
export type DayDraft = {
  id: SlotId
  weekday: Weekday
  startTime: string
  venueId: VenueId
  courtId?: CourtId
}

/** The court a day names, or its venue's only one. */
export function courtOfDay(venues: readonly Venue[], day: DayDraft): Court | undefined {
  const courts = venues.find((venue) => venue.id === day.venueId)?.courts ?? []
  return (
    courts.find((court) => court.id === day.courtId) ??
    (courts.length === 1 ? courts[0] : undefined)
  )
}

/**
 * A day at a place, starting from the day before it: the same time, and the
 * same weekday to change. The venue itself may not have been read yet, when it
 * was put in the app a moment ago: the day then names no court.
 */
export function dayAt(
  venueId: VenueId,
  venue: Venue | undefined,
  after: DayDraft | undefined,
): DayDraft {
  const [court, ...others] = venue?.courts ?? []
  return {
    id: newSlotId(),
    weekday: after?.weekday ?? 4,
    startTime: after?.startTime ?? '21:00',
    venueId,
    /* A venue with one court leaves nothing to choose. */
    ...(court !== undefined && others.length === 0 ? { courtId: court.id } : {}),
  }
}
