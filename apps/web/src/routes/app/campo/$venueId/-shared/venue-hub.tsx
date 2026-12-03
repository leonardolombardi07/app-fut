import { type Venue } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { chipClass } from '@/components/ui/chip'
import { cn } from '@/lib/cn'
import { now, useBookings } from '@/lib/data'
import { dot } from '@/lib/punctuation'
import { BackLink } from '../../../-shared/back-link'
import { HistoryControls } from '../../../-shared/history-controls'
import { DeleteVenue } from './delete-venue'
import { type VenueAccess } from './access'

export type VenueArea = 'overview' | 'agenda' | 'courts' | 'team' | 'media'

const areas = [
  { area: 'overview', label: 'venue.area.overview', to: '/app/campo/$venueId' },
  { area: 'agenda', label: 'venue.area.agenda', to: '/app/campo/$venueId/agenda' },
  { area: 'courts', label: 'venue.area.courts', to: '/app/campo/$venueId/campos' },
  { area: 'team', label: 'venue.area.team', to: '/app/campo/$venueId/equipe' },
  { area: 'media', label: 'venue.area.media', to: '/app/campo/$venueId/midia' },
] as const satisfies readonly { area: VenueArea; label: MessageKey; to: string }[]

/**
 * The frame of one venue: its name and where it is, with its areas as chips.
 * Each area is its own URL. A venue belongs to no group, so it wears none.
 */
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
  const bookings = useBookings(venue.id)
  const from = now()
  /* What waits for the venue's answer: a manager sees it from any area. */
  const waiting = access.manages
    ? bookings.filter((booking) => booking.status === 'requested' && booking.endsAt > from).length
    : 0

  return (
    <div className={cn(fill && 'flex h-dvh flex-col')}>
      <header className="z-20 shrink-0 border-b border-border bg-surface">
        <div className="flex w-full flex-col gap-1 pb-2 lg:flex-row lg:items-center lg:gap-6 lg:py-2 lg:pr-8">
          <div className="flex min-h-16 min-w-0 flex-1 items-center gap-2 px-4 md:px-8">
            <BackLink to="/app" />
            <div className="min-w-0 flex-1">
              <h1 className="flex items-center gap-2 font-display text-2xl leading-tight uppercase">
                <span className="truncate" data-testid="venue-name">
                  {venue.name}
                </span>
                {venue.claim.kind === 'claimed' ? (
                  <Badge tone="positive" className="max-sm:hidden">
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
            <HistoryControls />
            <DeleteVenue venue={venue} access={access} />
          </div>
          <nav
            aria-label={intl.formatMessage({ id: 'venue.areas' })}
            /* A phone scrolls the areas sideways in one row instead of stacking them. */
            className="scroll-strip flex gap-1.5 overflow-x-auto px-4 max-md:[&>*]:shrink-0 md:flex-wrap md:px-8 lg:justify-end lg:px-0"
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
                {item.area === 'agenda' && waiting > 0 ? (
                  <Badge tone="warning">
                    <span aria-hidden="true">{waiting}</span>
                    <span className="sr-only">
                      <FormattedMessage id="venue.agenda.waiting" values={{ count: waiting }} />
                    </span>
                  </Badge>
                ) : null}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main
        className={cn(
          'pb-nav flex w-full flex-col gap-4 px-4 pt-4 md:px-8 md:pb-10',
          fill && 'min-h-0 flex-1 md:pb-3',
        )}
      >
        {children}
      </main>
    </div>
  )
}
