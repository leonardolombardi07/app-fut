import { type Venue } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { chipClass } from '@/components/ui/chip'
import { cn } from '@/lib/cn'
import { useBookings, useNow } from '@/lib/data'
import { bookingsShown } from '@/lib/unfinished'
import { dot } from '@/lib/punctuation'
import { BackLink } from '../../../-shared/back-link'
import { ScrollTop } from '../../../-shared/scroll-top'
import { DeleteVenue } from './delete-venue'
import { type VenueAccess } from './access'
import { StripArrows } from '@/components/ui/strip-arrows'

export type VenueArea = 'overview' | 'agenda' | 'courts' | 'team' | 'media'

const allAreas = [
  { area: 'overview', label: 'venue.area.overview', to: '/app/local/$venueId' },
  { area: 'agenda', label: 'venue.area.agenda', to: '/app/local/$venueId/agenda' },
  { area: 'courts', label: 'venue.area.courts', to: '/app/local/$venueId/campos' },
  { area: 'team', label: 'venue.area.team', to: '/app/local/$venueId/equipe' },
  { area: 'media', label: 'venue.area.media', to: '/app/local/$venueId/midia' },
] as const satisfies readonly { area: VenueArea; label: MessageKey; to: string }[]

/* The agenda is the bookings area's: hidden with it, for everyone. */
const areas = bookingsShown ? allAreas : allAreas.filter((item) => item.area !== 'agenda')

/** A venue belongs to no group, so it wears none. */
export function VenueHub({
  venue,
  access,
  area,
  fill = false,
  children,
}: {
  venue: Venue
  access: VenueAccess
  area: VenueArea
  /** The area takes exactly the screen's height and scrolls inside itself, as a calendar does. */
  fill?: boolean
  children: ReactNode
}) {
  const intl = useIntl()

  return (
    <div className={cn('@container/hub', fill && 'flex h-dvh flex-col')}>
      <header className="z-20 shrink-0 border-b border-border bg-surface">
        <div className="flex w-full flex-col gap-1 pb-2 @5xl/hub:flex-row @5xl/hub:items-center @5xl/hub:gap-6 @5xl/hub:py-2 @5xl/hub:pr-8">
          <div className="flex min-h-16 min-w-0 flex-1 items-center gap-2 px-4 @2xl/hub:px-8">
            <BackLink to="/app" />
            <div className="min-w-0 flex-1">
              <h1 className="flex items-center gap-2 font-display text-2xl leading-tight uppercase">
                <span className="truncate" data-testid="venue-name">
                  {venue.name}
                </span>
                {venue.claim.kind === 'claimed' ? (
                  <Badge tone="positive" className="@max-lg/hub:hidden">
                    <FormattedMessage id="venue.claim.official" />
                  </Badge>
                ) : null}
              </h1>
              <p className="truncate text-xs text-text-muted">
                <FormattedMessage
                  id="venue.where"
                  values={{ neighborhood: venue.neighborhood, city: venue.city }}
                />
                {dot}
                <FormattedMessage id="venue.courts.count" values={{ count: venue.courts.length }} />
              </p>
            </div>
            <DeleteVenue venue={venue} access={access} />
          </div>
          <nav
            aria-label={intl.formatMessage({ id: 'venue.areas' })}
            className="scroll-strip flex gap-1.5 overflow-x-auto px-4 max-md:[&>*]:shrink-0 md:flex-wrap @2xl/hub:px-8 @5xl/hub:flex-nowrap @5xl/hub:px-0"
          >
            {areas.map((item) => (
              <Link
                key={item.area}
                to={item.to}
                params={{ venueId: venue.id }}
                aria-current={item.area === area ? 'page' : undefined}
                data-testid={`area-${item.area}`}
                className={cn(chipClass(item.area === area), 'max-md:px-3')}
              >
                <FormattedMessage id={item.label} />
                {item.area === 'agenda' && access.manages ? <Waiting venue={venue} /> : null}
              </Link>
            ))}
            <StripArrows />
          </nav>
        </div>
      </header>
      <main
        className={cn(
          'pb-nav flex w-full flex-col gap-4 px-4 pt-4 @2xl/hub:px-8 md:pb-10',
          fill && 'min-h-0 flex-1 md:pb-3',
        )}
      >
        {children}
      </main>
      {fill ? null : <ScrollTop />}
    </div>
  )
}

/** A manager sees what waits for an answer from any area. */
function Waiting({ venue }: { venue: Venue }) {
  const bookings = useBookings(venue.id)
  const from = useNow()
  const waiting = bookings.filter(
    (booking) => booking.status === 'requested' && booking.endsAt > from,
  ).length
  if (waiting === 0) return null
  return (
    <Badge tone="warning">
      <span aria-hidden="true">{waiting}</span>
      <span className="sr-only">
        <FormattedMessage id="venue.agenda.waiting" values={{ count: waiting }} />
      </span>
    </Badge>
  )
}
