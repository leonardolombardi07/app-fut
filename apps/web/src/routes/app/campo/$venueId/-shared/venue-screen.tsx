import { VenueId, type Venue } from '@repo/domain'
import { type ReactNode } from 'react'
import { useVenue } from '@/lib/data'
import { NotFound } from '../../../-shared/not-found'
import { useVenueAccess, type VenueAccess } from './access'
import { VenueHub, type VenueArea } from './venue-hub'

/**
 * One area of a venue: the frame, and what the viewer is to the venue,
 * computed once for everything in it.
 */
export function VenueScreen({
  venueId,
  area,
  fill = false,
  children,
}: {
  /** As the URL has it: the layout route parsed it already. */
  venueId: string
  area: VenueArea
  fill?: boolean
  children: (venue: Venue, access: VenueAccess) => ReactNode
}) {
  const venue = useVenue(VenueId.parse(venueId))
  if (!venue) return <NotFound />
  return (
    <Loaded venue={venue} area={area} fill={fill}>
      {children}
    </Loaded>
  )
}

function Loaded({
  venue,
  area,
  fill,
  children,
}: {
  venue: Venue
  area: VenueArea
  fill: boolean
  children: (venue: Venue, access: VenueAccess) => ReactNode
}) {
  const access = useVenueAccess(venue)
  return (
    <VenueHub venue={venue} access={access} area={area} fill={fill}>
      {children(venue, access)}
    </VenueHub>
  )
}
