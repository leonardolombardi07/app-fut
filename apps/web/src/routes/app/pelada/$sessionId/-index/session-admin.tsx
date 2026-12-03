import {
  bookingOutOfStep,
  calendarDay,
  displayName,
  holdsCourt,
  type Membership,
  type Player,
  type PlayerId,
  type Roster,
  type Session,
} from '@repo/domain'
import { Link, useNavigate } from '@tanstack/react-router'
import { CalendarCheck, CalendarPlus } from 'lucide-react'
import { useMemo, useState, useId } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import {
  answerSession,
  cancelSession,
  setSessionRules,
  updateSession,
  useBookings,
  useVenues,
} from '@/lib/data'
import { PlaceSelect, type Place } from '../../../-shared/place-select'
import { PlayerRow } from '../../../-shared/player-row'
import { Section } from '../../../-shared/screen'
import { toLocalInput } from '@/lib/local-time'

/**
 * The court for this pelada: the way to the venue's agenda to hold it, or the
 * booking it has and what the venue said. The booking is the venue's side of
 * the day; the pelada works without one.
 */
function CourtBooking({ session }: { session: Session }) {
  const venue = useVenues().find((row) => row.id === session.venueId)
  const booking = useBookings(session.venueId).find(
    (row) =>
      row.purpose.kind === 'session' && row.purpose.sessionId === session.id && holdsCourt(row),
  )
  if (!venue) return null
  const link = buttonClass({ variant: 'secondary', fullWidth: true })
  if (!booking) {
    return (
      <Link
        to="/app/campo/$venueId/agenda"
        params={{ venueId: venue.id }}
        search={{ sessao: session.id }}
        className={link}
        data-testid="session-book-court"
      >
        <CalendarPlus aria-hidden="true" className="size-4" />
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
      <CalendarCheck aria-hidden="true" className="size-4" />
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

/** Change when a scheduled session happens or how many play, or call it off. */
export function SessionEditor({ session }: { session: Session }) {
  const intl = useIntl()
  const formId = useId()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [when, setWhen] = useState(() => toLocalInput(new Date(session.startsAt)))
  /* Empty: no limit on places. */
  const [capacity, setCapacity] = useState(
    session.capacity === undefined ? '' : String(session.capacity),
  )
  const [showError, setShowError] = useState(false)
  const venues = useVenues()
  const [place, setPlace] = useState<Place>({
    venueId: session.venueId,
    ...(session.courtId === undefined ? {} : { courtId: session.courtId }),
  })
  /* Another court brings its usual team size along. */
  const [courtSize, setCourtSize] = useState<number>()

  const start = new Date(when)
  const places = capacity.trim() === '' ? null : Number(capacity)
  const valid =
    !Number.isNaN(start.getTime()) &&
    start.getTime() > Date.now() &&
    (places === null || (Number.isInteger(places) && places >= 2))

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          data-testid="session-edit"
          onClick={() => {
            setEditing(true)
          }}
        >
          <FormattedMessage id="session.edit" />
        </Button>
        <Button
          variant="danger"
          data-testid="session-cancel"
          onClick={() => {
            setCancelling(true)
          }}
        >
          <FormattedMessage id="session.cancel" />
        </Button>
      </div>
      <CourtBooking session={session} />

      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={editing}
        onOpenChange={setEditing}
        title={intl.formatMessage({ id: 'session.edit' })}
        footer={
          <Button type="submit" form={formId} fullWidth data-testid="session-save">
            <FormattedMessage id="session.edit.save" />
          </Button>
        }
      >
        <form
          noValidate
          id={formId}
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (!valid) {
              setShowError(true)
              return
            }
            void updateSession({
              sessionId: session.id,
              startsAt: start.toISOString(),
              capacity: places,
              place,
            }).then(async (saved) => {
              if (!saved) return
              if (courtSize !== undefined && courtSize !== session.playersPerTeam) {
                const sized = await setSessionRules({
                  sessionId: session.id,
                  playersPerTeam: courtSize,
                })
                if (!sized) return
              }
              setEditing(false)
            })
          }}
        >
          <TextField
            label={intl.formatMessage({ id: 'schedule.when' })}
            required
            type="datetime-local"
            value={when}
            onChange={(event) => {
              setWhen(event.target.value)
            }}
            {...(showError && !valid
              ? { error: intl.formatMessage({ id: 'schedule.error' }) }
              : {})}
          />
          <TextField
            label={intl.formatMessage({ id: 'schedule.capacity' })}
            help={intl.formatMessage({ id: 'schedule.capacity.editHelp' })}
            inputMode="numeric"
            placeholder={intl.formatMessage({ id: 'schedule.capacity.none' })}
            value={capacity}
            data-testid="session-capacity"
            onChange={(event) => {
              setCapacity(event.target.value)
            }}
          />
          <PlaceSelect
            venues={venues}
            value={place}
            onValueChange={(next, court) => {
              setPlace(next)
              setCourtSize(court?.playersPerTeam)
            }}
          />
        </form>
      </Sheet>

      {/* Calling a session off reaches everyone who confirmed, so it asks first. */}
      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={cancelling}
        onOpenChange={setCancelling}
        title={intl.formatMessage({ id: 'session.cancel.title' })}
        description={intl.formatMessage({ id: 'session.cancel.description' })}
        footer={
          <div className="flex flex-col gap-2">
            <Button
              variant="danger"
              fullWidth
              data-testid="session-cancel-confirm"
              onClick={() => {
                void cancelSession({ sessionId: session.id }).then((cancelled) => {
                  setCancelling(false)
                  if (cancelled) {
                    void navigate({
                      to: '/app/grupo/$groupId/peladas',
                      params: { groupId: session.groupId },
                    })
                  }
                })
              }}
            >
              <FormattedMessage id="session.cancel.confirm" />
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setCancelling(false)
              }}
            >
              <FormattedMessage id="session.cancel.keep" />
            </Button>
          </div>
        }
      />
    </>
  )
}

/**
 * Members who have not answered. An organizer can confirm any of them; doing so
 * skips the entry policy for that person, and the app keeps a record of it.
 */
export function Unanswered({
  session,
  roster,
  memberships,
  players,
}: {
  session: Session
  roster: Roster
  memberships: Membership[]
  players: Map<PlayerId, Player>
}) {
  const intl = useIntl()
  const waiting = useMemo(() => {
    const answered = new Set(
      [...roster.confirmed, ...roster.waitlist, ...roster.out].map((row) => row.playerId),
    )
    return memberships
      .filter((membership) => !answered.has(membership.playerId))
      .flatMap((membership) => {
        const player = players.get(membership.playerId)
        return player ? [player] : []
      })
      .sort((a, b) => displayName(a).localeCompare(displayName(b), 'pt-BR'))
  }, [roster, memberships, players])

  if (waiting.length === 0) return null
  return (
    <Section
      title={intl.formatMessage(
        { id: 'session.roster.titleCount' },
        { title: intl.formatMessage({ id: 'session.unanswered' }), count: waiting.length },
      )}
    >
      <p className="text-sm text-text-muted">
        <FormattedMessage id="session.unanswered.hint" />
      </p>
      <ul className="divide-y divide-border" data-testid="unanswered">
        {waiting.map((player) => (
          <PlayerRow
            key={player.id}
            player={player}
            detail={<FormattedMessage id={`position.${player.position}`} />}
            trailing={
              <Button
                variant="secondary"
                size="sm"
                data-testid={`confirm-${player.id}`}
                onClick={() => {
                  void answerSession({ sessionId: session.id, playerId: player.id, answer: 'in' })
                }}
              >
                <FormattedMessage id="session.unanswered.confirm" />
              </Button>
            }
          />
        ))}
      </ul>
    </Section>
  )
}
