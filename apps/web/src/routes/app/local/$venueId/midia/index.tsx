import { createFileRoute } from '@tanstack/react-router'
import { pageHead } from '@/lib/head'
import { VenueScreen } from '../-shared/venue-screen'
import { Gallery } from './-index/gallery'

export const Route = createFileRoute('/app/local/$venueId/midia/')({
  head: () => pageHead({ title: 'meta.venue.media.title' }),
  component: MediaScreen,
})

function MediaScreen() {
  const { venueId } = Route.useParams()
  return (
    <VenueScreen venueId={venueId} area="media">
      {(venue, access) => <Gallery venue={venue} editable={access.editable} />}
    </VenueScreen>
  )
}
