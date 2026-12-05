import { placeCourts, type Places, type Venue } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { MapPin } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Popover } from '@/components/ui/popover'
import { cn } from '@/lib/cn'
import { dot } from '@/lib/punctuation'

/* A finger gets the 44px it needs without the header's line growing. */
const coarse =
  'relative pointer-coarse:after:absolute pointer-coarse:after:-inset-y-3.5 pointer-coarse:after:inset-x-0'
const focus = 'rounded-sm focus-visible:outline-2 focus-visible:outline-action'

/**
 * Where a pelada or a championship is, in a header's line of facts. One venue
 * reads as before, with its court when the day has one; several read as the
 * first and "+2", which opens them all. The venue's name leads to its page.
 */
export function PlacesSummary({
  places,
  venues,
  main,
  className,
}: {
  places: Places
  venues: readonly Venue[]
  /** How the first venue is called in the list: the day's default, or the championship's main. */
  main: 'default' | 'main'
  className?: string
}) {
  const intl = useIntl()
  const listed = placeCourts(venues, places)
  const [first, ...others] = listed
  if (first === undefined) return null
  const court =
    others.length === 0 && places.main?.venueId === first.venue.id
      ? first.venue.courts.find((row) => row.id === places.main?.courtId)
      : undefined

  return (
    <span className={cn('flex min-w-0 items-center', className)} data-testid="places-summary">
      <Link
        to="/app/campo/$venueId"
        params={{ venueId: first.venue.id }}
        data-testid="venue-link"
        className={cn('min-w-0 truncate hover:underline', coarse, focus)}
      >
        {first.venue.name}
        {court === undefined ? null : (
          <>
            {dot}
            {court.name}
          </>
        )}
      </Link>
      {others.length === 0 ? null : (
        <Popover
          align="start"
          title={intl.formatMessage({ id: 'places.title' })}
          trigger={
            <button
              type="button"
              data-testid="places-more"
              className={cn(
                'ml-1 shrink-0 cursor-pointer rounded-full bg-surface-muted px-1.5 font-semibold text-text hover:bg-border',
                coarse,
                /* Narrower than a finger: its hit area also reaches sideways. */
                'pointer-coarse:after:-inset-x-3',
                focus,
              )}
            >
              <span aria-hidden="true">
                <FormattedMessage id="places.more" values={{ count: others.length }} />
              </span>
              <span className="sr-only">
                <FormattedMessage id="places.more.open" values={{ count: listed.length }} />
              </span>
            </button>
          }
        >
          <ul className="flex flex-col gap-1" data-testid="places-list">
            {listed.map(({ venue, courts }, index) => (
              <li key={venue.id}>
                <Link
                  to="/app/campo/$venueId"
                  params={{ venueId: venue.id }}
                  className={cn(
                    'flex min-h-11 items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-surface-muted',
                    focus,
                  )}
                >
                  <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-text-muted" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex items-center gap-2 font-semibold">
                      <span className="min-w-0 truncate">{venue.name}</span>
                      {index === 0 && places.main !== undefined ? (
                        <Badge tone="neutral">
                          <FormattedMessage
                            id={main === 'default' ? 'places.isDefault' : 'places.main'}
                          />
                        </Badge>
                      ) : null}
                    </span>
                    <span className="text-xs text-text-muted">
                      {courts.length === venue.courts.length ? (
                        <FormattedMessage id="places.courts.all" />
                      ) : (
                        intl.formatList(
                          courts.map((row) => row.name),
                          { type: 'conjunction' },
                        )
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Popover>
      )}
    </span>
  )
}
