import { bookingOutOfStep, calendarDay, holdsCourt, type Session } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { CalendarCheck, CalendarPlus } from 'lucide-react'
import { FormattedMessage } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { useBookings, useVenues } from '@/lib/data'

/**
 * The court for this pelada: the way to the venue's agenda to hold it, or the
 * booking it has and what the venue said. The booking is the venue's side of
 * the day; the pelada works without one.
 */
export function CourtBooking({ session }: { session: Session }) {
  const venue = useVenues().find((row) => row.id === session.venueId)
  const booking = useBookings(session.venueId).find(
    (row) =>
      row.purpose.kind === 'session' && row.purpose.sessionId === session.id && holdsCourt(row),
  )
  if (!venue) return null
  /* A long venue name wraps inside the button instead of running out of it. */
  const link = cn(
    buttonClass({ variant: 'secondary', fullWidth: true }),
    'py-2 text-center whitespace-normal',
  )
  if (!booking) {
    return (
      <Link
        to="/app/campo/$venueId/agenda"
        params={{ venueId: venue.id }}
        search={{ sessao: session.id }}
        className={link}
        data-testid="session-book-court"
      >
        <CalendarPlus aria-hidden="true" className="size-4 shrink-0" />
        <FormattedMessage id="session.court.book" values={{ venue: venue.name }} />
      </Link>
    )
  }
  return (
    <Link
      to="/app/campo/$venueId/agenda"
      params={{ venueId: venue.id }}
      search={{ dia: calendarDay(Date.parse(booking.startsAt), venue.timeZone), ver: 'dia' }}
      className={link}
      data-testid="session-court-booked"
    >
      <CalendarCheck aria-hidden="true" className="size-4 shrink-0" />
      <FormattedMessage
        id={
          bookingOutOfStep(booking, session)
            ? 'session.court.outOfStep'
            : booking.status === 'requested'
              ? 'session.court.requested'
              : 'session.court.booked'
        }
      />
    </Link>
  )
}
