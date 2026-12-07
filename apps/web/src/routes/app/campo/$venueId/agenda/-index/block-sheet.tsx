import {
  bookingOutOfStep,
  displayName,
  mayCancelBooking,
  seesBookingPrice,
  type BookingStatus,
  type GroupId,
  type Occupied,
  type Venue,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { AlertTriangle, ChevronRight } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge, type BadgeTone } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { cancelBooking, decideBooking, usePlayers, useViewer } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { type VenueAccess } from '../../-shared/access'
import { type BookingStart } from './booking-sheet'
import { type Agenda } from '../../-shared/use-agenda'

const statusTone: Record<BookingStatus, BadgeTone> = {
  requested: 'warning',
  confirmed: 'positive',
  declined: 'danger',
  cancelled: 'neutral',
}

function Fact({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="shrink-0 text-sm text-text-muted">{label}</dt>
      <dd className="min-w-0 text-right font-semibold">{children}</dd>
    </div>
  )
}

const row =
  'flex min-h-12 items-center justify-between gap-3 rounded-xl border border-border px-3 font-semibold hover:bg-surface-muted'

/**
 * What one block of the agenda stands for, and what the viewer may do about
 * it: the venue answers a request, and whoever asked gives a booking up.
 * Confirmed first, never undone: the other side is told (section 19).
 */
export function BlockSheet({
  venue,
  access,
  agenda,
  item,
  memberOf,
  onBook,
  onClose,
}: {
  venue: Venue
  access: VenueAccess
  agenda: Agenda
  item: Occupied
  /** The groups the viewer is in: only they open a pelada's page. */
  memberOf: ReadonlySet<GroupId>
  onBook: (start: BookingStart) => void
  onClose: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const viewer = useViewer()
  const players = usePlayers()
  const [sending, setSending] = useState(false)
  const court = venue.courts.find((each) => each.id === item.courtId)
  const when = intl.formatMessage(
    { id: 'venue.block.when' },
    {
      day: intl.formatDate(item.start, {
        timeZone: venue.timeZone,
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }),
      from: intl.formatTime(item.start, { timeZone: venue.timeZone }),
      until: intl.formatTime(item.end, { timeZone: venue.timeZone }),
    },
  )

  function run(command: Promise<boolean>): void {
    setSending(true)
    void command.then((applied) => {
      setSending(false)
      if (applied) onClose()
    })
  }

  const groupId = item.kind === 'booking' ? item.booking.groupId : undefined
  const group =
    item.kind === 'session'
      ? agenda.groups.get(item.groupId)
      : groupId && agenda.groups.get(groupId)
  const session =
    item.kind === 'session'
      ? agenda.sessions.get(item.sessionId)
      : item.kind === 'booking' && item.booking.purpose.kind === 'session'
        ? agenda.sessions.get(item.booking.purpose.sessionId)
        : undefined
  const competitionId =
    item.kind === 'game'
      ? item.competitionId
      : item.kind === 'booking' && item.booking.purpose.kind === 'competition'
        ? item.booking.purpose.competitionId
        : undefined
  const competition = competitionId && agenda.competitions.get(competitionId)

  const title =
    item.kind === 'booking' && item.booking.groupId === undefined
      ? intl.formatMessage({ id: 'venue.block.hold' })
      : (group?.name ?? competition?.name ?? intl.formatMessage({ id: 'venue.block.taken' }))

  let footer: ReactNode = null
  if (item.kind === 'booking') {
    const { booking } = item
    const mayCancel = mayCancelBooking(booking, {
      playerId: viewer.playerId,
      manages: access.manages,
      adminOf: access.adminOf,
    })
    const answers = access.manages && booking.status === 'requested'
    if (mayCancel || answers) {
      footer = (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          {mayCancel && booking.seriesId !== undefined ? (
            <Button
              variant="ghost"
              disabled={sending}
              data-testid="booking-cancel-following"
              onClick={() => {
                run(cancelBooking({ bookingId: booking.id, following: true }))
              }}
            >
              <FormattedMessage id="venue.block.cancelFollowing" />
            </Button>
          ) : null}
          {mayCancel ? (
            <Button
              variant="danger"
              disabled={sending}
              data-testid="booking-cancel"
              onClick={() => {
                /* A request is answered with a no; a booking that stands is cancelled. */
                run(
                  answers
                    ? decideBooking({ bookingId: booking.id, decision: 'declined' })
                    : cancelBooking({ bookingId: booking.id, following: false }),
                )
              }}
            >
              <FormattedMessage id={answers ? 'venue.block.decline' : 'venue.block.cancel'} />
            </Button>
          ) : null}
          {answers ? (
            <Button
              disabled={sending}
              data-testid="booking-confirm"
              onClick={() => {
                run(decideBooking({ bookingId: booking.id, decision: 'confirmed' }))
              }}
            >
              <FormattedMessage id="venue.block.confirm" />
            </Button>
          ) : null}
        </div>
      )
    }
  } else if (item.kind === 'session' && access.adminOf.includes(item.groupId)) {
    const courtId = item.courtId ?? venue.courts[0]?.id
    footer =
      courtId === undefined ? null : (
        <div className="flex justify-end">
          <Button
            data-testid="session-book"
            onClick={() => {
              onBook({ courtId, start: item.start, end: item.end, sessionId: item.sessionId })
            }}
          >
            <FormattedMessage id="venue.block.book" />
          </Button>
        </div>
      )
  }

  const booking = item.kind === 'booking' ? item.booking : undefined
  /* Money and who asked: the venue's managers and the group's organizers only. */
  const priced =
    booking && seesBookingPrice(booking, { manages: access.manages, adminOf: access.adminOf })
      ? booking
      : undefined
  const asker = priced && players.get(priced.requestedBy)

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={title}
      description={when}
      testId="block-sheet"
      footer={footer}
    >
      <div className="flex flex-col gap-4">
        <dl className="divide-y divide-border">
          {item.kind === 'booking' ? (
            <Fact label={<FormattedMessage id="venue.block.status" />}>
              <Badge tone={statusTone[item.booking.status]}>
                <FormattedMessage id={`venue.booking.status.${item.booking.status}`} />
              </Badge>
            </Fact>
          ) : (
            <Fact label={<FormattedMessage id="venue.block.status" />}>
              <Badge tone="neutral">
                <FormattedMessage
                  id={item.kind === 'session' ? 'venue.block.unbooked' : 'venue.block.game'}
                />
              </Badge>
            </Fact>
          )}
          <Fact label={<FormattedMessage id="venue.book.court" />}>
            {court?.name ?? <FormattedMessage id="venue.agenda.noCourt" />}
          </Fact>
          {item.kind === 'booking' &&
          item.booking.purpose.kind === 'other' &&
          /* A group's own words are for its people and the venue. */
          (item.booking.groupId === undefined ||
            access.manages ||
            memberOf.has(item.booking.groupId)) ? (
            item.booking.purpose.note === undefined ? null : (
              <Fact label={<FormattedMessage id="venue.block.note" />}>
                {item.booking.purpose.note}
              </Fact>
            )
          ) : null}
          {item.kind === 'booking' && item.booking.seriesId !== undefined ? (
            <Fact label={<FormattedMessage id="venue.block.repeat" />}>
              <FormattedMessage id="venue.block.repeat.weekly" />
            </Fact>
          ) : null}
          {priced ? (
            <Fact label={<FormattedMessage id="venue.block.price" />}>
              {priced.price === null ? (
                <FormattedMessage id="venue.book.price.agree" />
              ) : (
                format.money(priced.price)
              )}
            </Fact>
          ) : null}
          {asker ? (
            <Fact label={<FormattedMessage id="venue.block.by" />}>{displayName(asker)}</Fact>
          ) : null}
        </dl>
        {item.kind === 'booking' && session && bookingOutOfStep(item.booking, session) ? (
          <p className="flex items-start gap-2 text-sm text-warning" data-testid="booking-drift">
            <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <FormattedMessage id="venue.block.outOfStep" />
          </p>
        ) : null}
        {session && memberOf.has(session.groupId) ? (
          <Link to="/app/pelada/$sessionId" params={{ sessionId: session.id }} className={row}>
            <FormattedMessage id="venue.block.openSession" />
            <ChevronRight aria-hidden="true" className="size-5 text-text-muted" />
          </Link>
        ) : null}
        {competition ? (
          <Link
            to="/c/$address"
            params={{ address: competition.slug ?? competition.id }}
            className={row}
          >
            <span className="truncate">{competition.name}</span>
            <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
          </Link>
        ) : null}
      </div>
    </Sheet>
  )
}
