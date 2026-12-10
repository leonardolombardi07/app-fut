import { type Venue } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { FormattedMessage } from 'react-intl'
import { Card } from '@/components/ui/card'
import { pageHead } from '@/lib/head'
import { bookingsShown } from '@/lib/unfinished'
import { type VenueAccess } from './-shared/access'
import { useAgenda } from './-shared/use-agenda'
import { VenueScreen } from './-shared/venue-screen'
import { Amenities, Contact, Where } from './-index/about'
import { Changes, ComingUp, WhoPlays } from './-index/activity'
import { Hours } from './-index/hours'
import { Photos } from './-index/photos'
import { Place } from './-index/place'
import { Today } from './-index/today'

/* One page every group that plays there shares (architecture.md 21). */
export const Route = createFileRoute('/app/campo/$venueId/')({
  head: () => pageHead({ title: 'meta.venue.title' }),
  component: OverviewScreen,
})

function OverviewScreen() {
  const { venueId } = Route.useParams()
  return (
    <VenueScreen venueId={venueId} area="overview">
      {(venue, access) => <Overview venue={venue} access={access} />}
    </VenueScreen>
  )
}

function Overview({ venue, access }: { venue: Venue; access: VenueAccess }) {
  const { editable } = access
  const agenda = useAgenda(venue)
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-start lg:gap-x-10">
      <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 xl:items-start">
          <Where venue={venue} editable={editable} />
          <Place venue={venue} editable={editable} />
        </div>
        <Today venue={venue} agenda={agenda} />
        <Photos venue={venue} />
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 xl:items-start">
          <Hours venue={venue} editable={editable} />
          <div className="flex min-w-0 flex-col gap-6">
            <Amenities venue={venue} editable={editable} />
            <Contact venue={venue} editable={editable} />
          </div>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <ComingUp venue={venue} agenda={agenda} />
        <WhoPlays venue={venue} agenda={agenda} />
        <Changes venue={venue} />
        {venue.claim.kind === 'unclaimed' ? (
          <Card className="flex flex-col gap-1">
            <p className="font-semibold">
              <FormattedMessage id="venue.claim.title" />
            </p>
            <p className="text-sm text-text-muted">
              <FormattedMessage
                id="venue.claim.description"
                values={{ bookings: String(bookingsShown) }}
              />
            </p>
          </Card>
        ) : null}
      </div>
    </div>
  )
}
