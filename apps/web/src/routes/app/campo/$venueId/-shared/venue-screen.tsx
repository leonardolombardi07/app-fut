import { VenueId, type Venue } from '@repo/domain'
import { type ReactNode } from 'react'
import { useVenuePage } from '@/lib/data'
import { NotFound } from '../../../-shared/not-found'
import { useVenueAccess, type VenueAccess } from './access'
import { VenueHub, type VenueArea } from './venue-hub'

/** What the viewer is to the venue is computed once for everything in it. */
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
  const venue = useVenuePage(VenueId.parse(venueId)).venue
  if (venue === null) return <NotFound />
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
