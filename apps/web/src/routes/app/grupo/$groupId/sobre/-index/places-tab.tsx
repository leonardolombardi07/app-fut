import { usualVenueIds, type Group, type Venue } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ChevronRight, MapPin } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { useGroupVenues } from '@/lib/data'
import { dot } from '@/lib/punctuation'
import { GroupPeladaLink } from '../../../../-shared/address-setting'
import { Section } from '../../../../-shared/screen'
import { UsualDays } from './usual-days'

export function PlacesTab({ group, editable }: { group: Group; editable: boolean }) {
  const intl = useIntl()
  const venues = useGroupVenues(group.id)
  const byId = new Map(venues.map((venue) => [venue.id, venue]))
  const usual = usualVenueIds(group).flatMap((id) => byId.get(id) ?? [])

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start lg:gap-x-10">
      <UsualDays
        group={group}
        editable={editable}
        title={intl.formatMessage({ id: 'group.slots.title' })}
        help={intl.formatMessage({ id: 'group.slots.hint' })}
        /* The usual days' one link, for a member to pin in the group's chat; an outsider has no days. */
        footer={group.slots === undefined ? null : <GroupPeladaLink groupId={group.id} />}
      />

      <Section
        title={intl.formatMessage({ id: 'group.venues.title' })}
        help={intl.formatMessage({ id: 'group.venues.hint' })}
      >
        {usual.length === 0 ? (
          <p className="text-sm text-text-muted" data-testid="group-venues-empty">
            <FormattedMessage
              id={group.slots === undefined ? 'about.places.members' : 'group.venues.empty'}
            />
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
      to="/app/local/$venueId"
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
