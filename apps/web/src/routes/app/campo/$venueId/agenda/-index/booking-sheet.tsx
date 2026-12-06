import {
  bookingClash,
  instantOf,
  maxBookingWeeks,
  priceOf,
  spanProblem,
  weeklySpans,
  zoned,
  type Booking,
  type BookingPurpose,
  type CourtId,
  type GroupId,
  type SessionId,
  type Venue,
} from '@repo/domain'
import { useNavigate } from '@tanstack/react-router'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { TextField } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import { requestBooking, useNow } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { space } from '@/lib/punctuation'
import { type VenueAccess } from '../../-shared/access'
import { type Agenda } from '../../-shared/use-agenda'

/** What the sheet opens with: a span picked on the grid, or a pelada to book for. */
export type BookingStart = {
  courtId: CourtId
  start: number
  end: number
  sessionId?: SessionId
}

/** Who the court is held for: one of the viewer's groups, or the venue itself. */
type For = GroupId | 'venue'

type Draft = {
  courtId: CourtId
  day: string
  from: string
  until: string
  for: For
  /** "other", "session:<id>" or "competition:<id>" */
  purpose: string
  note: string
  weeks: number
}

function clock(minutes: number): string {
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

function minutesOf(time: string): number | undefined {
  const match = /^(\d{2}):(\d{2})$/.exec(time)
  return match ? Number(match[1]) * 60 + Number(match[2]) : undefined
}

/**
 * Hold a court: for one of the groups the viewer organizes, tied to a pelada
 * or a championship of it if they say, once or week after week. A form: it is
 * sent once, and the venue answers.
 */
export function BookingSheet({
  venue,
  access,
  agenda,
  bookings,
  start,
  onClose,
}: {
  venue: Venue
  access: VenueAccess
  agenda: Agenda
  bookings: readonly Booking[]
  start: BookingStart
  onClose: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const navigate = useNavigate()
  const formId = useId()
  const [sending, setSending] = useState(false)
  const [draft, setDraft] = useState<Draft>(() => {
    const local = zoned(start.start, venue.timeZone)
    const session = start.sessionId === undefined ? undefined : agenda.sessions.get(start.sessionId)
    const group = session?.groupId ?? access.adminOf[0]
    return {
      courtId: start.courtId,
      day: local.day,
      from: clock(local.minutes),
      until: clock(local.minutes + Math.round((start.end - start.start) / 60_000)),
      for: group ?? 'venue',
      purpose: session ? `session:${session.id}` : 'other',
      note: '',
      weeks: 1,
    }
  })

  const from = minutesOf(draft.from)
  const until = minutesOf(draft.until)
  /* An end at or before the start is the next morning, as the venue's hours are. */
  const first =
    from === undefined || until === undefined || draft.day === ''
      ? undefined
      : {
          start: instantOf(draft.day, from, venue.timeZone),
          end: instantOf(draft.day, until > from ? until : until + 24 * 60, venue.timeZone),
        }
  const spans = first ? weeklySpans(first, draft.weeks, venue.timeZone) : []
  const problem = first ? spanProblem(first.start, first.end) : undefined
  const at = useNow()
  const past = first !== undefined && first.start < Date.parse(at)
  const clash = spans.find((span) => bookingClash(bookings, { courtId: draft.courtId, ...span }))
  const price = first ? priceOf(venue, draft.courtId, first.start, first.end) : null

  const groupId = draft.for === 'venue' ? undefined : draft.for
  const from0 = at
  const sessions = [...agenda.sessions.values()]
    .filter(
      (session) =>
        session.groupId === groupId &&
        session.venueId === venue.id &&
        session.status === 'scheduled' &&
        session.startsAt >= from0,
    )
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const competitions = [...agenda.competitions.values()].filter(
    (competition) => competition.groupId === groupId && competition.status !== 'finished',
  )

  function purposeOf(): BookingPurpose {
    const [kind, id] = draft.purpose.split(':')
    const session = sessions.find((row) => row.id === id)
    if (kind === 'session' && session) return { kind: 'session', sessionId: session.id }
    const competition = competitions.find((row) => row.id === id)
    if (kind === 'competition' && competition) {
      return { kind: 'competition', competitionId: competition.id }
    }
    const note = draft.note.trim()
    return note === '' ? { kind: 'other' } : { kind: 'other', note }
  }

  /** A pelada has its own day and time: booking for it starts there. */
  function choosePurpose(value: string): void {
    const session = sessions.find((row) => `session:${row.id}` === value)
    if (!session) {
      setDraft({ ...draft, purpose: value })
      return
    }
    const local = zoned(Date.parse(session.startsAt), venue.timeZone)
    const length =
      from === undefined || until === undefined ? 90 : (until > from ? until : until + 1440) - from
    setDraft({
      ...draft,
      purpose: value,
      day: local.day,
      from: clock(local.minutes),
      until: clock(local.minutes + length),
      courtId: session.courtId ?? draft.courtId,
      /* One pelada is one day. */
      weeks: 1,
    })
  }

  const forOptions: { value: For; label: string }[] = access.adminOf.flatMap((id) => {
    const group = agenda.groups.get(id)
    return group ? [{ value: id, label: group.name }] : []
  })
  if (access.manages) {
    forOptions.push({ value: 'venue', label: intl.formatMessage({ id: 'venue.book.for.venue' }) })
  }
  const answered = venue.claim.kind === 'unclaimed' || access.manages
  const ready =
    first !== undefined && problem === undefined && !past && clash === undefined && !sending
  const repeats = draft.purpose.startsWith('session:') ? 1 : draft.weeks

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={intl.formatMessage({ id: 'venue.book.title' })}
      testId="booking-sheet"
      footer={
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm" data-testid="booking-price">
            {price === null ? (
              <span className="text-text-muted">
                <FormattedMessage
                  id={venue.rates.length === 0 ? 'venue.book.price.none' : 'venue.book.price.agree'}
                />
              </span>
            ) : (
              <>
                <span className="font-semibold">{format.money(price * repeats)}</span>
                <span className="text-text-muted">
                  {space}
                  <FormattedMessage id="venue.book.price.list" values={{ weeks: repeats }} />
                </span>
              </>
            )}
          </p>
          <Button type="submit" form={formId} disabled={!ready} data-testid="booking-submit">
            <FormattedMessage id={answered ? 'venue.book.submit' : 'venue.book.request'} />
          </Button>
        </div>
      }
    >
      <form
        id={formId}
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!ready) return
          setSending(true)
          const purpose = purposeOf()
          void requestBooking({
            venueId: venue.id,
            courtId: draft.courtId,
            ...(groupId === undefined ? {} : { groupId }),
            purpose,
            spans: spans.slice(0, repeats),
          }).then((applied) => {
            setSending(false)
            if (!applied) return
            onClose()
            /*
             * Asked for from a pelada, for that pelada: back to it, where the
             * booking now shows. The venue's agenda was only the way there.
             */
            if (purpose.kind === 'session' && purpose.sessionId === start.sessionId) {
              void navigate({
                to: '/app/pelada/$sessionId',
                params: { sessionId: purpose.sessionId },
              })
            }
          })
        }}
      >
        {forOptions.length > 1 ? (
          <Combobox<For>
            label={intl.formatMessage({ id: 'venue.book.for' })}
            required
            value={draft.for}
            options={forOptions}
            data-testid="booking-for"
            onValueChange={(value) => {
              setDraft({ ...draft, for: value, purpose: 'other' })
            }}
          />
        ) : null}
        {groupId === undefined ? null : (
          <Combobox
            label={intl.formatMessage({ id: 'venue.book.purpose' })}
            required
            value={draft.purpose}
            data-testid="booking-purpose"
            onValueChange={choosePurpose}
            options={[
              { value: 'other', label: intl.formatMessage({ id: 'venue.book.purpose.other' }) },
              ...sessions.map((session) => ({
                value: `session:${session.id}`,
                group: intl.formatMessage({ id: 'venue.book.purpose.sessions' }),
                label:
                  session.name ??
                  intl.formatMessage(
                    { id: 'venue.book.purpose.session' },
                    {
                      day: intl.formatDate(session.startsAt, {
                        timeZone: venue.timeZone,
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      }),
                    },
                  ),
              })),
              ...competitions.map((competition) => ({
                value: `competition:${competition.id}`,
                group: intl.formatMessage({ id: 'venue.book.purpose.competitions' }),
                label: competition.name,
              })),
            ]}
          />
        )}
        {draft.purpose === 'other' ? (
          <TextField
            label={intl.formatMessage({
              id: groupId === undefined ? 'venue.book.note.venue' : 'venue.book.note',
            })}
            value={draft.note}
            maxLength={80}
            data-testid="booking-note"
            onChange={(event) => {
              setDraft({ ...draft, note: event.target.value })
            }}
          />
        ) : null}
        {venue.courts.length > 1 ? (
          <Combobox<CourtId>
            label={intl.formatMessage({ id: 'venue.book.court' })}
            required
            value={draft.courtId}
            data-testid="booking-court"
            options={venue.courts.map((court) => ({ value: court.id, label: court.name }))}
            onValueChange={(courtId) => {
              setDraft({ ...draft, courtId })
            }}
          />
        ) : null}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <TextField
            label={intl.formatMessage({ id: 'venue.book.day' })}
            type="date"
            required
            value={draft.day}
            data-testid="booking-day"
            onChange={(event) => {
              setDraft({ ...draft, day: event.target.value })
            }}
          />
          <TextField
            label={intl.formatMessage({ id: 'venue.book.from' })}
            type="time"
            step={1800}
            required
            value={draft.from}
            data-testid="booking-from"
            onChange={(event) => {
              setDraft({ ...draft, from: event.target.value })
            }}
          />
          <TextField
            label={intl.formatMessage({ id: 'venue.book.until' })}
            type="time"
            step={1800}
            required
            value={draft.until}
            data-testid="booking-until"
            onChange={(event) => {
              setDraft({ ...draft, until: event.target.value })
            }}
          />
        </div>
        {problem !== undefined || past || clash !== undefined ? (
          <p role="alert" className="-mt-2 text-sm text-danger" data-testid="booking-problem">
            {problem !== undefined ? (
              <FormattedMessage id={`venue.book.problem.${problem}`} />
            ) : past ? (
              <FormattedMessage id="venue.book.problem.past" />
            ) : (
              <FormattedMessage
                id="venue.book.problem.taken"
                values={{
                  day: intl.formatDate(clash?.start, {
                    timeZone: venue.timeZone,
                    day: 'numeric',
                    month: 'long',
                  }),
                }}
              />
            )}
          </p>
        ) : null}
        {draft.purpose.startsWith('session:') ? null : (
          <Stepper
            label={intl.formatMessage({ id: 'venue.book.weeks' })}
            required
            decreaseLabel={intl.formatMessage({ id: 'venue.book.weeks.less' })}
            increaseLabel={intl.formatMessage({ id: 'venue.book.weeks.more' })}
            min={1}
            max={maxBookingWeeks}
            value={draft.weeks}
            onValueChange={(weeks) => {
              setDraft({ ...draft, weeks })
            }}
          />
        )}
        <p className="text-sm text-text-muted">
          <FormattedMessage
            id={
              access.manages
                ? 'venue.book.hint.manager'
                : venue.claim.kind === 'claimed'
                  ? 'venue.book.hint.request'
                  : 'venue.book.hint.unclaimed'
            }
          />
        </p>
      </form>
    </Sheet>
  )
}
