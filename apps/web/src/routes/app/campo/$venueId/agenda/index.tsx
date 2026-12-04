import {
  CourtId,
  SessionId,
  addDays,
  instantOf,
  occupiedKey,
  sessionBlockMinutes,
  weekdayOf,
  zoned,
  type Occupied,
  type Venue,
} from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react'
import { useId, useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { IconButton } from '@/components/ui/icon-button'
import { Segmented } from '@/components/ui/segmented'
import { cn } from '@/lib/cn'
import { useBookings, useMembershipsOf, useNow, useViewer } from '@/lib/data'
import { pageHead } from '@/lib/head'
import { type VenueAccess } from '../-shared/access'
import { VenueScreen } from '../-shared/venue-screen'
import { BlockSheet } from './-index/block-sheet'
import { BookingSheet, type BookingStart } from './-index/booking-sheet'
import { TimeGrid, type BlockLook } from './-index/time-grid'
import { useAgenda } from '../-shared/use-agenda'
import { StripArrows } from '@/components/ui/strip-arrows'

const View = z.enum(['dia', 'semana'])
type View = z.infer<typeof View>

/**
 * The agenda's state in the address, so a day or a court can be linked to and
 * Back restores it. `sessao` opens the booking form for that pelada.
 */
const AgendaSearch = z.object({
  dia: z.iso.date().optional().catch(undefined),
  ver: View.optional().catch(undefined),
  campo: CourtId.optional().catch(undefined),
  sessao: SessionId.optional().catch(undefined),
})

export const Route = createFileRoute('/app/campo/$venueId/agenda/')({
  validateSearch: AgendaSearch,
  head: () => pageHead({ title: 'meta.venue.agenda.title' }),
  component: AgendaScreen,
})

function AgendaScreen() {
  const { venueId } = Route.useParams()
  return (
    <VenueScreen venueId={venueId} area="agenda" fill>
      {(venue, access) => <Agenda venue={venue} access={access} />}
    </VenueScreen>
  )
}

function Agenda({ venue, access }: { venue: Venue; access: VenueAccess }) {
  const intl = useIntl()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const viewer = useViewer()
  const memberships = useMembershipsOf(viewer.playerId)
  const memberOf = useMemo(
    () => new Set(memberships.map((membership) => membership.groupId)),
    [memberships],
  )
  const agenda = useAgenda(venue)
  const bookings = useBookings(venue.id)
  const nowMs = Date.parse(useNow())
  const today = zoned(nowMs, venue.timeZone).day

  /* A phone shows a day; a wider screen has room for the week. */
  const [wide] = useState(() => window.matchMedia('(min-width: 48rem)').matches)
  const view: View = search.ver ?? (wide ? 'semana' : 'dia')
  const day = search.dia ?? today
  const days =
    view === 'dia'
      ? [day]
      : Array.from({ length: 7 }, (_, index) => addDays(day, index - weekdayOf(day)))
  const courts = venue.courts.filter(
    (court) => search.campo === undefined || court.id === search.campo,
  )
  const canBook = access.manages || access.adminOf.length > 0

  const [booking, setBooking] = useState<BookingStart | undefined>(() => {
    /* Arriving from a pelada: its day and court, ready to send. */
    const session = search.sessao === undefined ? undefined : agenda.sessions.get(search.sessao)
    const courtId = session?.courtId ?? venue.courts[0]?.id
    if (!session || courtId === undefined || !access.adminOf.includes(session.groupId)) {
      return undefined
    }
    const start = Date.parse(session.startsAt)
    return {
      courtId,
      start,
      end: start + sessionBlockMinutes * 60_000,
      sessionId: session.id,
    }
  })
  const [openKey, setOpenKey] = useState<Occupied>()

  function go(next: { dia?: string | undefined; ver?: View; campo?: CourtId | undefined }): void {
    void navigate({
      search: (previous) => ({ ...previous, sessao: undefined, ...next }),
      replace: true,
    })
  }

  function look(item: Occupied): BlockLook {
    if (item.kind === 'session') {
      return {
        title:
          agenda.groups.get(item.groupId)?.name ?? intl.formatMessage({ id: 'venue.block.taken' }),
        detail: intl.formatMessage({ id: 'venue.block.unbooked' }),
        tone: 'loose',
      }
    }
    if (item.kind === 'game') {
      return {
        title:
          agenda.competitions.get(item.competitionId)?.name ??
          intl.formatMessage({ id: 'venue.block.taken' }),
        detail: intl.formatMessage({ id: 'venue.block.game' }),
        tone: 'loose',
      }
    }
    const { booking: row } = item
    const { purpose } = row
    /* What a group calls its day, or wrote on its booking, is for its people and the venue. */
    const told = row.groupId === undefined || access.manages || memberOf.has(row.groupId)
    const detail = !told
      ? undefined
      : purpose.kind === 'session'
        ? (agenda.sessions.get(purpose.sessionId)?.name ??
          intl.formatMessage({ id: 'venue.block.session' }))
        : purpose.kind === 'competition'
          ? agenda.competitions.get(purpose.competitionId)?.name
          : purpose.note
    if (row.groupId === undefined) {
      return {
        title: detail ?? intl.formatMessage({ id: 'venue.block.hold' }),
        detail: detail === undefined ? undefined : intl.formatMessage({ id: 'venue.block.hold' }),
        tone: 'hold',
      }
    }
    return {
      title:
        agenda.groups.get(row.groupId)?.name ?? intl.formatMessage({ id: 'venue.block.taken' }),
      detail:
        row.status === 'requested'
          ? intl.formatMessage({ id: 'venue.booking.status.requested' })
          : detail,
      tone: row.status === 'requested' ? 'requested' : memberOf.has(row.groupId) ? 'own' : 'other',
    }
  }

  /*
   * What the venue answered with a no, or took back: it left the grid, so the
   * organizer who asked is told here until its time passes.
   */
  const refused = bookings
    .filter(
      (row) =>
        (row.status === 'declined' ||
          (row.status === 'cancelled' && row.decidedBy !== viewer.playerId)) &&
        Date.parse(row.endsAt) > nowMs &&
        (row.requestedBy === viewer.playerId ||
          (row.groupId !== undefined && access.adminOf.includes(row.groupId))),
    )
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .map((row): Occupied => ({
      kind: 'booking',
      booking: row,
      courtId: row.courtId,
      start: Date.parse(row.startsAt),
      end: Date.parse(row.endsAt),
    }))

  /* What waits for an answer: the venue's to give, or the viewer's own asking. */
  const waiting = agenda.items.filter(
    (item) =>
      item.kind === 'booking' &&
      item.booking.status === 'requested' &&
      item.end > nowMs &&
      (access.manages ||
        (item.booking.groupId !== undefined && access.adminOf.includes(item.booking.groupId))),
  )

  const first = days[0] ?? day
  const last = days.at(-1) ?? day
  const range =
    view === 'dia'
      ? intl.formatDate(instantOf(day, 12 * 60, venue.timeZone), {
          timeZone: venue.timeZone,
          /* A phone's toolbar has room for "qua., 02/12", not for the long form. */
          weekday: wide ? 'long' : 'short',
          day: wide ? 'numeric' : '2-digit',
          month: wide ? 'long' : '2-digit',
        })
      : intl.formatDateTimeRange(
          instantOf(first, 12 * 60, venue.timeZone),
          instantOf(last, 12 * 60, venue.timeZone),
          { timeZone: venue.timeZone, day: 'numeric', month: 'short', year: 'numeric' },
        )
  const step = view === 'dia' ? 1 : 7

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" data-testid="venue-agenda">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2" data-testid="agenda-toolbar">
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="secondary"
            data-testid="agenda-today"
            onClick={() => {
              go({ dia: undefined })
            }}
          >
            <FormattedMessage id="venue.agenda.today" />
          </Button>
          <IconButton
            label={intl.formatMessage({
              id: view === 'dia' ? 'venue.agenda.previous.day' : 'venue.agenda.previous.week',
            })}
            data-testid="agenda-previous"
            onClick={() => {
              go({ dia: addDays(day, -step) })
            }}
          >
            <ChevronLeft aria-hidden="true" className="size-5" />
          </IconButton>
          <IconButton
            label={intl.formatMessage({
              id: view === 'dia' ? 'venue.agenda.next.day' : 'venue.agenda.next.week',
            })}
            data-testid="agenda-next"
            onClick={() => {
              go({ dia: addDays(day, step) })
            }}
          >
            <ChevronRight aria-hidden="true" className="size-5" />
          </IconButton>
        </div>
        <h2
          className="min-w-0 flex-1 truncate text-lg font-semibold first-letter:uppercase"
          aria-live="polite"
          data-testid="agenda-range"
        >
          {range}
        </h2>
        {canBook ? (
          <Button
            size="sm"
            /* Icon alone on a phone: still a full thumb target. */
            className="max-sm:min-h-11 max-sm:px-3"
            data-testid="agenda-book"
            onClick={() => {
              const courtId = courts[0]?.id ?? venue.courts[0]?.id
              if (courtId === undefined) return
              /* The next full hour of the day shown, or of today when it is today. */
              const base = day === today ? zoned(nowMs, venue.timeZone).minutes : 18 * 60
              const start = instantOf(day, (Math.floor(base / 60) + 1) * 60, venue.timeZone)
              setBooking({ courtId, start, end: start + 60 * 60_000 })
            }}
          >
            <CalendarPlus aria-hidden="true" className="size-4" />
            {/* On a phone the icon says it: the day's name needs the room. */}
            <span className="max-sm:sr-only">
              <FormattedMessage id="venue.agenda.book" />
            </span>
          </Button>
        ) : null}
        <div className="flex w-full flex-wrap items-center gap-2 2xl:w-auto">
          {venue.courts.length > 1 ? (
            <div
              role="group"
              aria-label={intl.formatMessage({ id: 'venue.agenda.courts' })}
              className="scroll-strip flex min-w-0 flex-1 gap-1.5 overflow-x-auto 2xl:flex-none"
            >
              <Chip
                active={search.campo === undefined}
                aria-pressed={search.campo === undefined}
                className="shrink-0"
                onClick={() => {
                  go({ campo: undefined })
                }}
              >
                <FormattedMessage id="venue.agenda.courts.all" />
              </Chip>
              {venue.courts.map((court) => (
                <Chip
                  key={court.id}
                  active={search.campo === court.id}
                  aria-pressed={search.campo === court.id}
                  className="shrink-0"
                  data-testid={`agenda-court-${court.id}`}
                  onClick={() => {
                    go({ campo: court.id })
                  }}
                >
                  {court.name}
                </Chip>
              ))}
              <StripArrows />
            </div>
          ) : null}
          <div className="shrink-0">
            <Segmented<View>
              label={intl.formatMessage({ id: 'venue.agenda.view' })}
              value={view}
              onValueChange={(ver) => {
                go({ ver })
              }}
              options={[
                { value: 'dia', label: intl.formatMessage({ id: 'venue.agenda.view.day' }) },
                { value: 'semana', label: intl.formatMessage({ id: 'venue.agenda.view.week' }) },
              ]}
            />
          </div>
        </div>
      </div>

      <Answers
        venue={venue}
        testId="agenda-waiting"
        title={
          <FormattedMessage
            id={access.manages ? 'venue.agenda.waiting' : 'venue.agenda.waiting.mine'}
            values={{ count: waiting.length }}
          />
        }
        items={waiting}
        tone="warning"
        onOpen={setOpenKey}
      />
      <Answers
        venue={venue}
        testId="agenda-refused"
        title={<FormattedMessage id="venue.agenda.refused" values={{ count: refused.length }} />}
        items={refused}
        tone="danger"
        onOpen={setOpenKey}
      />

      <TimeGrid
        venue={venue}
        days={days}
        courts={courts}
        items={agenda.items}
        today={today}
        now={nowMs}
        canBook={canBook}
        look={look}
        onPick={setBooking}
        onOpen={setOpenKey}
        onDay={(dia) => {
          go({ dia, ver: 'dia' })
        }}
      />

      {openKey ? (
        <BlockSheet
          venue={venue}
          access={access}
          agenda={agenda}
          item={openKey}
          memberOf={memberOf}
          onBook={(start) => {
            setOpenKey(undefined)
            setBooking(start)
          }}
          onClose={() => {
            setOpenKey(undefined)
          }}
        />
      ) : null}
      {booking ? (
        <BookingSheet
          venue={venue}
          access={access}
          agenda={agenda}
          bookings={bookings}
          start={booking}
          onClose={() => {
            setBooking(undefined)
          }}
        />
      ) : null}
    </div>
  )
}

/** Bookings to look at, as chips over the grid: each opens what it stands for. */
function Answers({
  venue,
  title,
  items,
  tone,
  testId,
  onOpen,
}: {
  venue: Venue
  title: ReactNode
  items: readonly Occupied[]
  tone: 'warning' | 'danger'
  testId: string
  onOpen: (item: Occupied) => void
}) {
  const intl = useIntl()
  const titleId = useId()
  if (items.length === 0) return null
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        'flex shrink-0 flex-wrap items-center gap-2 rounded-2xl border px-3 py-2',
        tone === 'warning' ? 'border-warning' : 'border-danger',
      )}
      data-testid={testId}
    >
      <h3 id={titleId} className="text-sm font-semibold">
        {title}
      </h3>
      {items.map((item) => (
        <Chip
          key={occupiedKey(item)}
          active={false}
          data-testid={`answer-${occupiedKey(item)}`}
          onClick={() => {
            onOpen(item)
          }}
        >
          {intl.formatDate(item.start, {
            timeZone: venue.timeZone,
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </Chip>
      ))}
    </section>
  )
}
