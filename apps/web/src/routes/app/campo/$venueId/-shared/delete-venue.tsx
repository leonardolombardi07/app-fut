import {
  holdsCourt,
  mayCancelBooking,
  type Booking,
  type BookingStatus,
  type Venue,
} from '@repo/domain'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge, type BadgeTone } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  cancelBooking,
  deleteVenue,
  useBookings,
  useVenueAgenda,
  useVenueChanges,
  useViewer,
} from '@/lib/data'
import { bookingsShown } from '@/lib/unfinished'
import { ConfirmDelete, DeleteItem, MoreMenu } from '../../../-shared/confirm-delete'
import { type VenueAccess } from './access'

/** Deleting: for whoever added it or may edit it, and only once nothing uses it, as the API checks. */
export function DeleteVenue({ venue, access }: { venue: Venue; access: VenueAccess }) {
  const viewer = useViewer()
  const added = useVenueChanges(venue.id).some(
    (change) => change.kind === 'created' && change.by === viewer.playerId,
  )
  if (!access.editable && !added) return null
  return <Delete venue={venue} access={access} />
}

function Delete({ venue, access }: { venue: Venue; access: VenueAccess }) {
  const intl = useIntl()
  const navigate = useNavigate()
  const [asking, setAsking] = useState(false)
  /* Every group's use, not only the viewer's, by the rule `deleteVenue` refuses with. */
  const agenda = useVenueAgenda(venue.id)
  const bookings = useBookings(venue.id)
  /*
   * A booking that holds a court blocks the delete in every build, the agenda
   * shown or not (C24.11): listed here to give up, so none blocks it unseen.
   */
  const held = bookings.filter(holdsCourt)
  const blocked = agenda.usedBesidesBookings
    ? intl.formatMessage(
        { id: 'delete.venue.inUse' },
        /* Bookings listed below are named even where the agenda is hidden. */
        { bookings: String(bookingsShown || held.length > 0) },
      )
    : held.length > 0
      ? intl.formatMessage({ id: 'delete.venue.held' })
      : undefined

  return (
    <>
      <MoreMenu testId="venue-more">
        <DeleteItem
          label={intl.formatMessage({ id: 'delete.venue.action' })}
          testId="venue-delete"
          onSelect={() => {
            setAsking(true)
          }}
        />
      </MoreMenu>
      <ConfirmDelete
        open={asking}
        onOpenChange={setAsking}
        title={intl.formatMessage({ id: 'delete.venue.title' }, { name: venue.name })}
        description={intl.formatMessage(
          { id: 'delete.venue.description' },
          { bookings: String(bookingsShown) },
        )}
        blocked={blocked}
        confirm={intl.formatMessage({ id: 'delete.venue.action' })}
        testId="venue-delete-dialog"
        onConfirm={async () => {
          const deleted = await deleteVenue({ venueId: venue.id })
          if (deleted) void navigate({ to: '/app' })
          return deleted
        }}
      >
        {held.length === 0 ? undefined : (
          <Held venue={venue} access={access} held={held} groups={agenda.groups} />
        )}
      </ConfirmDelete>
    </>
  )
}

const statusTone: Record<BookingStatus, BadgeTone> = {
  requested: 'warning',
  confirmed: 'positive',
  declined: 'danger',
  cancelled: 'neutral',
}

/**
 * The bookings that hold a court here, soonest first; a weekly series is one
 * line from its first held date, given up with all that follow it.
 */
function Held({
  venue,
  access,
  held,
  groups,
}: {
  venue: Venue
  access: VenueAccess
  held: readonly Booking[]
  groups: readonly { groupId: string; name: string }[]
}) {
  const viewer = useViewer()
  const lines: Booking[] = []
  const series = new Set<string>()
  for (const booking of [...held].sort((a, b) => a.startsAt.localeCompare(b.startsAt))) {
    if (booking.seriesId !== undefined) {
      if (series.has(booking.seriesId)) continue
      series.add(booking.seriesId)
    }
    lines.push(booking)
  }
  function mayCancel(booking: Booking): boolean {
    return mayCancelBooking(booking, {
      playerId: viewer.playerId,
      manages: access.manages,
      adminOf: access.adminOf,
    })
  }
  const othersHold = lines.some((booking) => !mayCancel(booking))
  return (
    <section className="flex flex-col gap-3" data-testid="venue-delete-held">
      <h3 className="font-semibold">
        <FormattedMessage id="delete.venue.held.title" values={{ count: held.length }} />
      </h3>
      <ul className="flex flex-col gap-2">
        {lines.map((booking) => (
          <HeldLine
            key={booking.id}
            venue={venue}
            booking={booking}
            holder={groups.find((group) => group.groupId === booking.groupId)?.name}
            cancellable={mayCancel(booking)}
          />
        ))}
      </ul>
      {othersHold ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="delete.venue.held.others" />
        </p>
      ) : null}
    </section>
  )
}

function HeldLine({
  venue,
  booking,
  holder,
  cancellable,
}: {
  venue: Venue
  booking: Booking
  /** The group's name, when the booking is a group's. */
  holder: string | undefined
  cancellable: boolean
}) {
  const intl = useIntl()
  const [sending, setSending] = useState(false)
  const court = venue.courts.find((each) => each.id === booking.courtId)
  const weekly = booking.seriesId !== undefined
  const when = intl.formatMessage(
    { id: 'venue.block.when' },
    {
      day: intl.formatDate(booking.startsAt, {
        timeZone: venue.timeZone,
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      }),
      from: intl.formatTime(booking.startsAt, { timeZone: venue.timeZone }),
      until: intl.formatTime(booking.endsAt, { timeZone: venue.timeZone }),
    },
  )
  return (
    <li
      className="flex flex-col gap-2 rounded-xl border border-border p-3"
      data-testid="venue-delete-held-booking"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold">
            {booking.groupId === undefined ? (
              <FormattedMessage id="venue.block.hold" />
            ) : (
              (holder ?? <FormattedMessage id="venue.block.taken" />)
            )}
          </p>
          <p className="text-sm text-text-muted">
            {intl.formatMessage(
              { id: 'delete.venue.held.when' },
              {
                when,
                court: court?.name ?? intl.formatMessage({ id: 'venue.agenda.noCourt' }),
                weekly: String(weekly),
              },
            )}
          </p>
        </div>
        <Badge tone={statusTone[booking.status]}>
          <FormattedMessage id={`venue.booking.status.${booking.status}`} />
        </Badge>
      </div>
      {cancellable ? (
        <Button
          variant="secondary"
          className="self-end"
          disabled={sending}
          data-testid="venue-delete-held-cancel"
          onClick={() => {
            setSending(true)
            /* A series goes with the dates after it: one tap gives up what blocks the venue. */
            void cancelBooking({ bookingId: booking.id, following: weekly }).then(() => {
              setSending(false)
            })
          }}
        >
          <FormattedMessage id={weekly ? 'venue.block.cancelFollowing' : 'venue.block.cancel'} />
        </Button>
      ) : null}
    </li>
  )
}
