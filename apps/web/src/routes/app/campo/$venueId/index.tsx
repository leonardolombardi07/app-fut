import { VenueId } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { useGroups, useVenues } from '@/lib/data'
import { NotFound } from '../../-shared/not-found'
import { Screen, Section } from '../../-shared/screen'

/*
 * A venue is a first-class entity from day one: where it is, its courts, and
 * which groups play there. Claiming the page, availability and booking are the
 * later B2B side.
 */
export const Route = createFileRoute('/app/campo/$venueId/')({
  params: { parse: (raw) => ({ venueId: VenueId.parse(raw.venueId) }) },
  component: VenueScreen,
})

function VenueScreen() {
  const intl = useIntl()
  const { venueId } = Route.useParams()
  const venues = useVenues()
  const groups = useGroups()
  const venue = venues.find((row) => row.id === venueId)
  if (!venue) return <NotFound />
  const playing = groups.filter((group) => group.venueId === venue.id)

  return (
    <Screen
      kicker={intl.formatMessage({ id: 'venue.kicker' })}
      title={venue.name}
      back={{ to: '/app' }}
      className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-10"
    >
      <p className="text-text-muted">
        <FormattedMessage
          id="venue.where"
          values={{ neighborhood: venue.neighborhood, city: venue.city }}
        />
      </p>

      <Section title={intl.formatMessage({ id: 'venue.courts' })}>
        <ul className="divide-y divide-border" data-testid="venue-courts">
          {venue.courts.map((court) => (
            <li key={court.name} className="flex min-h-12 items-center justify-between gap-3 py-2">
              <span className="font-semibold">{court.name}</span>
              <span className="text-text-muted">
                <FormattedMessage id={`format.${court.format}`} />
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={intl.formatMessage({ id: 'venue.groups' })}>
        {playing.length === 0 ? (
          <p className="text-text-muted">
            <FormattedMessage id="venue.groups.empty" />
          </p>
        ) : (
          <ul className="divide-y divide-border" data-testid="venue-groups">
            {playing.map((group) => (
              <li key={group.id} className="py-2">
                {/* Name and schedule only: a venue page never exposes a group's members or money. */}
                <p className="font-semibold">{group.name}</p>
                <p className="text-sm text-text-muted">
                  <FormattedMessage
                    id="venue.groups.when"
                    values={{
                      weekday: intl.formatMessage({
                        id: `weekday.${group.weekday as 0 | 1 | 2 | 3 | 4 | 5 | 6}`,
                      }),
                      time: group.startTime,
                    }}
                  />
                </p>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Card className="flex flex-col gap-1">
        <p className="font-semibold">
          <FormattedMessage id="venue.claim.title" />
        </p>
        <p className="text-sm text-text-muted">
          <FormattedMessage id="venue.claim.description" />
        </p>
      </Card>
    </Screen>
  )
}
