import { createFileRoute } from '@tanstack/react-router'
import { useClubs } from '@/lib/data'
import { pageHead } from '@/lib/head'
import { VenueScreen } from '../-shared/venue-screen'
import { Managers } from './-index/managers'
import { Staff } from './-index/staff'

export const Route = createFileRoute('/app/campo/$venueId/equipe/')({
  head: () => pageHead({ title: 'meta.venue.team.title' }),
  component: TeamScreen,
})

/** The venue's people: who answers for it in the app, and who works there. */
function TeamScreen() {
  const { venueId } = Route.useParams()
  const clubs = useClubs()
  return (
    <VenueScreen venueId={venueId} area="team">
      {(venue, access) => {
        const { claim } = venue
        const club =
          claim.kind === 'claimed' ? clubs.find((row) => row.id === claim.clubId) : undefined
        return (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-start lg:gap-x-10">
            <div className="min-w-0 lg:col-span-2">
              <Staff venue={venue} editable={access.editable} />
            </div>
            <Managers venue={venue} club={club} manages={access.manages} />
          </div>
        )
      }}
    </VenueScreen>
  )
}
