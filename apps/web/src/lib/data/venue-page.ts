import { type QueryResult, type VenueId } from '@repo/domain'
import { useMemo } from 'react'
import { useNamedQueries } from './named-queries'

/** A venue's own page as served (`venuePage`); `venue` is null when there is no such venue. */
export type VenuePage = QueryResult<'venuePageOnPage'>

/**
 * A venue's own page: the venue, its club, who changed it, its photos and its
 * bookings, answered by the API (`venuePage`), since nobody holds the
 * country's venues (the directory has no subject). Waits for its answer.
 */
const noPage: VenuePage = {
  venue: null,
  club: null,
  manages: false,
  editable: false,
  changes: [],
  media: [],
  bookings: [],
}

export function useVenuePage(venueId: VenueId): VenuePage {
  const inputs = useMemo(() => [{ venueId }], [venueId])
  const [answer] = useNamedQueries('venuePageOnPage', inputs)
  return answer ?? noPage
}
