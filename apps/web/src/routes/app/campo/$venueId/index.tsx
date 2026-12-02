import { VenueId } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { useVenue } from '@/lib/data'
import { NotFound } from '../../-shared/not-found'
import { Screen } from '../../-shared/screen'
import { Amenities, Contact, Where } from './-index/about'
import { useMayEdit } from './-index/access'
import { Changes, ComingUp, WhoPlays } from './-index/activity'
import { Courts } from './-index/courts'
import { Hours } from './-index/hours'
import { pageHead } from '@/lib/head'

/*
 * A venue is first-class: one page every group that plays there shares. Until
 * a club claims it, the admins of those groups keep it up to date, and every
 * edit is logged. Claiming, availability and booking are the later B2B side.
 */
export const Route = createFileRoute('/app/campo/$venueId/')({
  head: () => pageHead({ title: 'meta.venue.title' }),
  params: { parse: (raw) => ({ venueId: VenueId.parse(raw.venueId) }) },
  component: VenueScreen,
})

function VenueScreen() {
  const { venueId } = Route.useParams()
  const venue = useVenue(venueId)
  return venue ? <VenuePage venue={venue} /> : <NotFound />
}

function VenuePage({ venue }: { venue: NonNullable<ReturnType<typeof useVenue>> }) {
  const intl = useIntl()
  const editable = useMayEdit(venue)

  return (
    <Screen
      group={null}
      kicker={intl.formatMessage({ id: 'venue.kicker' })}
      title={venue.name}
      back={{ to: '/app' }}
    >
      {/* Phones read it top to bottom; wide screens put what it is beside who uses it. */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-start lg:gap-x-10">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
          <Where venue={venue} editable={editable} />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 xl:items-start">
            <Courts venue={venue} editable={editable} />
            <Hours venue={venue} editable={editable} />
          </div>
          <Amenities venue={venue} editable={editable} />
          <Contact venue={venue} editable={editable} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <ComingUp venue={venue} />
          <WhoPlays venue={venue} />
          <Changes venue={venue} />
          {venue.claim.kind === 'unclaimed' ? (
            <Card className="flex flex-col gap-1">
              <p className="font-semibold">
                <FormattedMessage id="venue.claim.title" />
              </p>
              <p className="text-sm text-text-muted">
                <FormattedMessage id="venue.claim.description" />
              </p>
            </Card>
          ) : null}
        </div>
      </div>
    </Screen>
  )
}
