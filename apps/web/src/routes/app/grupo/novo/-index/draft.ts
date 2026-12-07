import { type CourtId, type SlotId, type Venue, type VenueId } from '@repo/domain'
import { newSlotId } from '@/lib/data'
import { type Weekday } from '@/lib/weekday'

/*
 * A group has no list of places of its own: its places are the venues of its
 * usual days (`usualVenueIds`). A place is kept only once a day is at it.
 */

/** A usual day before the group exists. The time is as typed, checked on sending. */
export type DayDraft = {
  id: SlotId
  weekday: Weekday
  startTime: string
  venueId: VenueId
  courtId?: CourtId
}

/**
 * Starts from the day before it. The venue may not have been read yet, when it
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
