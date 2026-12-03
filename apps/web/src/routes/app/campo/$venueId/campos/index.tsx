import { createFileRoute } from '@tanstack/react-router'
import { pageHead } from '@/lib/head'
import { VenueScreen } from '../-shared/venue-screen'
import { Courts } from './-index/courts'
import { Rates } from './-index/rates'

export const Route = createFileRoute('/app/campo/$venueId/campos/')({
  head: () => pageHead({ title: 'meta.venue.courts.title' }),
  component: CourtsScreen,
})

/** The venue's courts and what an hour on them costs: side by side where there is room. */
function CourtsScreen() {
  const { venueId } = Route.useParams()
  return (
    <VenueScreen venueId={venueId} area="courts">
      {(venue, access) => (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start lg:gap-x-10">
          <Courts venue={venue} editable={access.editable} />
          <Rates venue={venue} editable={access.editable} />
        </div>
      )}
    </VenueScreen>
  )
}
