import { usualVenueIds, type Group, type Venue } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ChevronRight, MapPin } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { useVenues } from '@/lib/data'
import { dot } from '@/lib/punctuation'
import { Section } from '../../../../-shared/screen'
import { UsualDays } from './usual-days'

/**
 * Where and when the group plays: its usual days and the venues they are at.
 * Everyone sees them; organizers change them.
 */
export function PlacesTab({ group, editable }: { group: Group; editable: boolean }) {
  const intl = useIntl()
  const venues = useVenues()
  const byId = new Map(venues.map((venue) => [venue.id, venue]))
  const usual = usualVenueIds(group).flatMap((id) => byId.get(id) ?? [])

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start lg:gap-x-10">
      <UsualDays
        group={group}
        editable={editable}
        title={intl.formatMessage({ id: 'group.slots.title' })}
        help={intl.formatMessage({ id: 'group.slots.hint' })}
      />

      <Section
        title={intl.formatMessage({ id: 'group.venues.title' })}
        help={intl.formatMessage({ id: 'group.venues.hint' })}
      >
        {usual.length === 0 ? (
          <p className="text-sm text-text-muted" data-testid="group-venues-empty">
            <FormattedMessage id="group.venues.empty" />
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-2" data-testid="group-venues">
            {usual.map((venue) => (
              <li key={venue.id}>
                <VenueCard venue={venue} />
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  )
}

/** A venue the group plays at; the whole card opens its page. */
function VenueCard({ venue }: { venue: Venue }) {
  const intl = useIntl()
  const formats = [...new Set(venue.courts.map((court) => court.format))]
  return (
    <Link
      to="/app/campo/$venueId"
      params={{ venueId: venue.id }}
      data-testid="group-venue-card"
      className="flex min-h-16 items-center gap-3 rounded-2xl border border-border bg-surface p-4 hover:bg-surface-muted"
    >
      <MapPin aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{venue.name}</p>
        <p className="truncate text-sm text-text-muted">
          {venue.address ?? (
            <FormattedMessage
              id="venue.where"
              values={{ neighborhood: venue.neighborhood, city: venue.city }}
            />
          )}
        </p>
        <p className="truncate text-sm text-text-muted">
          <FormattedMessage id="venue.courts.count" values={{ count: venue.courts.length }} />
          {dot}
          {intl.formatList(formats.map((format) => intl.formatMessage({ id: `format.${format}` })))}
        </p>
      </div>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
    </Link>
  )
}
