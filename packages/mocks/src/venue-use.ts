import { holdsCourt, type ResourceName, type Row, type VenueId } from '@repo/domain'

/** The rows of a resource still in sight (not deleted). */
type Rows = <Name extends ResourceName>(name: Name) => readonly Row<Name>[]

/**
 * Whether anything still in sight points at the venue: a pelada or a game
 * there, a group's usual day, a championship, a booking that holds a court.
 * `deleteVenue` refuses while it is; `venueAgenda` says it, so the page asks
 * the same question before offering to delete.
 */
export function venueUsed(rows: Rows, venueId: VenueId): boolean {
  return (
    venueUsedBesidesBookings(rows, venueId) ||
    rows('bookings').some((row) => row.venueId === venueId && holdsCourt(row))
  )
}

/**
 * The same, leaving out bookings: what an organizer cannot give up from the
 * venue's delete sheet, where the bookings that hold it are listed to cancel.
 */
export function venueUsedBesidesBookings(rows: Rows, venueId: VenueId): boolean {
  return (
    rows('sessions').some(
      (row) => row.venueId === venueId || row.places?.some((use) => use.venueId === venueId),
    ) ||
    rows('matches').some(
      (row) => row.context.kind === 'session' && row.context.place?.venueId === venueId,
    ) ||
    rows('groups').some((row) => (row.slots ?? []).some((slot) => slot.venueId === venueId)) ||
    rows('competitions').some(
      (row) => row.venueId === venueId || row.places?.some((use) => use.venueId === venueId),
    )
  )
}
