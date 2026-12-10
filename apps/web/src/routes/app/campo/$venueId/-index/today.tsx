import { addDays, instantOf, occupiedKey, zoned, type Occupied, type Venue } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useNow } from '@/lib/data'
import { dot } from '@/lib/punctuation'
import { bookingsShown } from '@/lib/unfinished'
import { Section } from '../../../-shared/screen'
import { type Agenda } from '../-shared/use-agenda'

/** The same projection as the agenda, so a pelada nobody booked the court for is never shown as free. */
export function Today({ venue, agenda }: { venue: Venue; agenda: Agenda }) {
  const intl = useIntl()
  const nowMs = Date.parse(useNow())
  const today = zoned(nowMs, venue.timeZone).day
  const end = instantOf(addDays(today, 1), 0, venue.timeZone)
  const left = agenda.items.filter((item) => item.end > nowMs && item.start < end)
  /* A pelada with no court named may be on any of them: said apart, never as "free". */
  const loose = left.filter((item) => item.courtId === undefined)

  function who(item: Occupied): string {
    if (item.kind === 'game') {
      return (
        agenda.competitions.get(item.competitionId)?.name ??
        intl.formatMessage({ id: 'venue.block.game' })
      )
    }
    const groupId = item.kind === 'session' ? item.groupId : item.booking.groupId
    const group = groupId === undefined ? undefined : agenda.groups.get(groupId)
    if (group) return group.name
    /* Only the venue's own holds reach here: their reason is the venue's to show. */
    const purpose = item.kind === 'booking' ? item.booking.purpose : undefined
    return (
      (purpose?.kind === 'other' ? purpose.note : undefined) ??
      /* With bookings hidden, a court a stored booking holds is still taken: said without naming the booking. */
      intl.formatMessage({ id: bookingsShown ? 'venue.block.hold' : 'venue.block.taken' })
    )
  }

  function spans(items: readonly Occupied[]) {
    return (
      <ul className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1 text-sm">
        {items.map((item) => (
          <li key={occupiedKey(item)} className="min-w-0 truncate">
            <span className="font-semibold">
              <FormattedMessage
                id="venue.agenda.span"
                values={{
                  from: intl.formatTime(item.start, { timeZone: venue.timeZone }),
                  until: intl.formatTime(item.end, { timeZone: venue.timeZone }),
                }}
              />
            </span>
            <span className="text-text-muted">
              {dot}
              {who(item)}
            </span>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <Section
      title={intl.formatMessage({ id: 'venue.today' })}
      action={
        /* The agenda is the bookings area's. */
        bookingsShown ? (
          <Link
            to="/app/campo/$venueId/agenda"
            params={{ venueId: venue.id }}
            className={buttonClass({ variant: 'ghost', size: 'sm' })}
            data-testid="today-agenda"
          >
            <FormattedMessage id="venue.today.agenda" />
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        ) : undefined
      }
    >
      <Card className="py-1">
        <ul className="divide-y divide-border" data-testid="venue-today">
          {venue.courts.map((court) => {
            const own = left.filter((item) => item.courtId === court.id)
            return (
              <li key={court.id} className="flex min-h-14 items-center gap-3 py-2">
                <p className="w-24 shrink-0 truncate font-semibold sm:w-32">{court.name}</p>
                {own.length === 0 ? (
                  <Badge tone={loose.length === 0 ? 'positive' : 'neutral'}>
                    <FormattedMessage
                      id={
                        loose.length === 0
                          ? 'venue.today.free'
                          : bookingsShown
                            ? 'venue.today.unbooked'
                            : 'venue.today.maybe'
                      }
                    />
                  </Badge>
                ) : (
                  spans(own)
                )}
              </li>
            )
          })}
          {loose.length === 0 ? null : (
            <li className="flex min-h-14 items-center gap-3 py-2">
              <p className="w-24 shrink-0 truncate font-semibold sm:w-32">
                <FormattedMessage id="venue.agenda.noCourt" />
              </p>
              {spans(loose)}
            </li>
          )}
        </ul>
      </Card>
    </Section>
  )
}
