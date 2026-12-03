import {
  addDays,
  bookingStepMinutes,
  instantOf,
  occupiedKey,
  openingOn,
  weekdayOf,
  type Court,
  type CourtId,
  type Occupied,
  type Venue,
} from '@repo/domain'
import { useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { asWeekday } from '@/lib/weekday'

/*
 * Days as columns and the hours down the side, as a calendar app draws them.
 * Each day holds one lane per court, so two courts taken at the same hour sit
 * side by side. Everything is laid out in the venue's own clock.
 *
 * A block's place follows data (it starts at 19:30 and lasts 90 minutes), so
 * it cannot be a class: like a note on a photo, it is set on the element.
 */

const dayMinutes = 24 * 60
const slots = dayMinutes / bookingStepMinutes
const hours = Array.from({ length: 24 }, (_, hour) => hour)

export type Span = { courtId: CourtId; start: number; end: number }

/** How a block reads and looks. The screen decides: it knows who is looking. */
export type BlockLook = {
  title: string
  detail: string | undefined
  tone: 'own' | 'other' | 'requested' | 'hold' | 'loose'
}

const toneClass: Record<BlockLook['tone'], string> = {
  own: 'bg-action text-on-action',
  other: 'border border-border border-l-4 border-l-action bg-surface-muted text-text',
  requested: 'border-2 border-dashed border-warning bg-surface text-text',
  hold: 'border border-border bg-surface-muted text-text-muted',
  loose: 'border border-dashed border-text-muted bg-surface text-text',
}

/** Places an element down a day: from and until as fractions of it. */
function useSpan<Element extends HTMLElement>(
  from: number,
  until: number,
): RefObject<Element | null> {
  const ref = useRef<Element>(null)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    element.style.setProperty('top', `${String(from * 100)}%`)
    element.style.setProperty('height', `${String((until - from) * 100)}%`)
  }, [from, until])
  return ref
}

function clock(minutes: number): string {
  const inDay = ((minutes % dayMinutes) + dayMinutes) % dayMinutes
  return `${String(Math.floor(inDay / 60)).padStart(2, '0')}:${String(inDay % 60).padStart(2, '0')}`
}

function minutesOf(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
}

/**
 * When the venue is shut on a day, as fractions of it. Nothing when its hours
 * are not known: unknown is never drawn as closed.
 */
function closedSpans(venue: Pick<Venue, 'hours'>, day: string): [number, number][] {
  if (venue.hours.length === 0) return []
  const weekday = weekdayOf(day)
  const open: [number, number][] = []
  const own = openingOn(venue.hours, weekday)
  if (own) {
    const from = minutesOf(own.opens)
    const until = minutesOf(own.closes)
    open.push([from, until > from ? until : dayMinutes])
  }
  /* The night before may run into this morning. */
  const before = openingOn(venue.hours, (weekday + 6) % 7)
  if (before && minutesOf(before.closes) <= minutesOf(before.opens)) {
    open.push([0, minutesOf(before.closes)])
  }
  open.sort((a, b) => a[0] - b[0])
  const closed: [number, number][] = []
  let cursor = 0
  for (const [from, until] of open) {
    if (from > cursor) closed.push([cursor / dayMinutes, from / dayMinutes])
    cursor = Math.max(cursor, until)
  }
  if (cursor < dayMinutes) closed.push([cursor / dayMinutes, 1])
  return closed
}

function Shade({ from, until }: { from: number; until: number }) {
  const ref = useSpan<HTMLDivElement>(from, until)
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bg-surface-muted"
    />
  )
}

function Block({
  from,
  until,
  look,
  time,
  onOpen,
  testId,
}: {
  from: number
  until: number
  look: BlockLook
  /** "19:30 - 21:00" */
  time: string
  onOpen: () => void
  testId: string
}) {
  const ref = useSpan<HTMLButtonElement>(from, until)
  return (
    <button
      ref={ref}
      type="button"
      data-testid={testId}
      className={cn(
        'absolute inset-x-0.5 z-10 flex min-h-5 flex-col overflow-hidden rounded-lg px-1.5 py-0.5 text-left text-xs leading-tight shadow-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-text',
        toneClass[look.tone],
      )}
      onClick={onOpen}
    >
      <span className="truncate font-semibold">{look.title}</span>
      <span className="truncate opacity-80">{time}</span>
      {look.detail === undefined ? null : (
        <span className="truncate opacity-80">{look.detail}</span>
      )}
    </button>
  )
}

/** The span being dragged out on a lane, before it is let go. */
function Picking({ from, until }: { from: number; until: number }) {
  const ref = useSpan<HTMLDivElement>(from, until)
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0.5 z-10 rounded-lg border-2 border-action bg-drop"
    />
  )
}

function NowLine({ at }: { at: number }) {
  const ref = useSpan<HTMLDivElement>(at, at)
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-danger"
    />
  )
}

type LaneProps = {
  venue: Venue
  day: string
  /** `undefined`: what is at the venue with no court named. */
  court: Court | undefined
  /** A week of lanes: each is narrower. */
  dense: boolean
  items: readonly Occupied[]
  now: number
  canBook: boolean
  look: (item: Occupied) => BlockLook
  onPick: (span: Span) => void
  onOpen: (item: Occupied) => void
}

function Lane({ venue, day, court, dense, items, now, canBook, look, onPick, onOpen }: LaneProps) {
  const intl = useIntl()
  const dayStart = instantOf(day, 0, venue.timeZone)
  const dayEnd = instantOf(addDays(day, 1), 0, venue.timeZone)
  const length = dayEnd - dayStart
  const [picking, setPicking] = useState<{ from: number; to: number }>()
  /*
   * A mouse press captures the pointer, so its click never reaches the slot:
   * the pick is made when the button comes up. When it was made, so the click
   * some browsers still send is not a second pick.
   */
  const pickedAt = useRef(-1)

  function slotAt(event: PointerEvent<HTMLDivElement>): number {
    const box = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientY - box.top) / box.height
    return Math.min(slots - 1, Math.max(0, Math.floor(ratio * slots)))
  }

  function pick(first: number, last: number): void {
    if (!court) return
    const start = instantOf(day, first * bookingStepMinutes, venue.timeZone)
    const end = instantOf(day, (last + 1) * bookingStepMinutes, venue.timeZone)
    onPick({ courtId: court.id, start, end })
  }

  const dayLabel = intl.formatDate(dayStart, {
    timeZone: venue.timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const bookable = canBook && court !== undefined

  return (
    <div
      className={cn(
        'relative flex-1 border-l border-border first:border-l-0',
        dense ? 'min-w-16' : 'min-w-28',
      )}
      data-testid={`lane-${day}-${court?.id ?? 'none'}`}
      /* A mouse drags a span out; a finger scrolls, and taps a slot instead. */
      onPointerDown={(event) => {
        if (!bookable || event.pointerType !== 'mouse' || event.button !== 0) return
        if (!(event.target instanceof HTMLElement) || event.target.dataset.slot === undefined)
          return
        const index = slotAt(event)
        setPicking({ from: index, to: index })
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={(event) => {
        if (!picking || !event.currentTarget.hasPointerCapture(event.pointerId)) return
        const to = slotAt(event)
        if (to !== picking.to) setPicking({ from: picking.from, to })
      }}
      onPointerUp={(event) => {
        if (!picking) return
        event.currentTarget.releasePointerCapture(event.pointerId)
        setPicking(undefined)
        pickedAt.current = event.timeStamp
        const first = Math.min(picking.from, picking.to)
        const last = Math.max(picking.from, picking.to)
        /* A click without a drag asks for an hour: the form changes it. */
        pick(first, first === last ? Math.min(slots - 1, first + 1) : last)
      }}
      onPointerCancel={() => {
        setPicking(undefined)
      }}
    >
      {closedSpans(venue, day).map(([from, until]) => (
        <Shade key={from} from={from} until={until} />
      ))}
      <div className="relative flex flex-col">
        {Array.from({ length: slots }, (_, index) => {
          const minutes = index * bookingStepMinutes
          const past = instantOf(day, minutes + bookingStepMinutes, venue.timeZone) <= now
          const line = cn('h-6 w-full', index % 2 === 0 && 'border-t border-border')
          return bookable && !past ? (
            <button
              key={index}
              type="button"
              data-slot={index}
              className={cn(
                line,
                'drag-source cursor-cell hover:bg-drop focus-visible:bg-drop focus-visible:outline-none',
              )}
              /* A finger's tap and the keyboard's Enter: a mouse was answered on its way up. */
              onClick={(event) => {
                if (event.timeStamp - pickedAt.current < 500) return
                pick(index, Math.min(slots - 1, index + 1))
              }}
            >
              <span className="sr-only">
                <FormattedMessage
                  id="venue.agenda.slot"
                  values={{ court: court.name, day: dayLabel, time: clock(minutes) }}
                />
              </span>
            </button>
          ) : (
            <div key={index} className={line} />
          )
        })}
      </div>
      {items.map((item) => {
        const from = Math.max(item.start, dayStart)
        const until = Math.min(item.end, dayEnd)
        if (until <= from) return null
        const startMinutes = Math.round((item.start - dayStart) / 60_000)
        const endMinutes = Math.round((item.end - dayStart) / 60_000)
        return (
          <Block
            key={occupiedKey(item)}
            testId={`block-${occupiedKey(item)}`}
            from={(from - dayStart) / length}
            until={(until - dayStart) / length}
            look={look(item)}
            time={intl.formatMessage(
              { id: 'venue.agenda.span' },
              { from: clock(startMinutes), until: clock(endMinutes) },
            )}
            onOpen={() => {
              onOpen(item)
            }}
          />
        )
      })}
      {picking ? (
        <Picking
          from={Math.min(picking.from, picking.to) / slots}
          until={(Math.max(picking.from, picking.to) + 1) / slots}
        />
      ) : null}
      {now >= dayStart && now < dayEnd ? <NowLine at={(now - dayStart) / length} /> : null}
    </div>
  )
}

/**
 * The agenda of some days: one for a phone or a close look, seven for a week.
 * A block opens what it stands for. Whoever may book taps a free half hour,
 * reaches it with the keyboard, or drags a span out with a mouse.
 */
export function TimeGrid({
  venue,
  days,
  courts,
  items,
  today,
  now,
  canBook,
  look,
  onPick,
  onOpen,
  onDay,
}: {
  venue: Venue
  /** "YYYY-MM-DD", in order. */
  days: readonly string[]
  /** The courts shown, each a lane of every day. */
  courts: readonly Court[]
  items: readonly Occupied[]
  today: string
  now: number
  canBook: boolean
  look: (item: Occupied) => BlockLook
  onPick: (span: Span) => void
  onOpen: (item: Occupied) => void
  /** A day's header opens that day alone. */
  onDay: (day: string) => void
}) {
  const intl = useIntl()
  const box = useRef<HTMLDivElement>(null)
  const shown = new Set(courts.map((court) => court.id))
  const first = days[0] ?? today
  const from = instantOf(first, 0, venue.timeZone)
  const until = instantOf(addDays(days.at(-1) ?? today, 1), 0, venue.timeZone)
  const inView = items.filter(
    (item) =>
      item.end > from &&
      item.start < until &&
      (item.courtId === undefined || shown.has(item.courtId)),
  )
  /* A pelada whose group named no court still happens here: it gets a lane of its own. */
  const loose = inView.some((item) => item.courtId === undefined)
  const lanes: (Court | undefined)[] = loose ? [...courts, undefined] : [...courts]
  const names = lanes.length > 1
  const dense = days.length > 1

  /* Open on the first thing that matters, not at midnight: once per range shown. */
  const opensAt = Math.min(
    ...days.flatMap((day) => {
      const span = openingOn(venue.hours, weekdayOf(day))
      return span ? [minutesOf(span.opens)] : []
    }),
    ...inView.map((item) => Math.max(0, Math.round((item.start - from) / 60_000) % dayMinutes)),
    17 * 60,
  )
  const scrolledFor = useRef('')
  useLayoutEffect(() => {
    const element = box.current
    const key = `${first}/${String(days.length)}`
    if (!element || scrolledFor.current === key) return
    const body = element.querySelector<HTMLElement>('[data-hours]')
    if (!body || body.offsetHeight === 0) return
    scrolledFor.current = key
    element.scrollTo({
      top: Math.max(0, (opensAt / dayMinutes) * body.offsetHeight - 24),
      behavior: 'instant',
    })
  })

  return (
    <div
      ref={box}
      role="region"
      aria-label={intl.formatMessage({ id: 'venue.area.agenda' })}
      tabIndex={0}
      className="scroll-thin min-h-0 flex-1 overflow-auto rounded-2xl border border-border bg-surface"
      data-testid="agenda-grid"
    >
      <div className="flex min-w-max">
        {/* The hours, held at the side while the days scroll under them. */}
        <div className="sticky left-0 z-30 w-12 shrink-0 border-r border-border bg-surface">
          <div className={cn('sticky top-0 z-10 bg-surface', names ? 'h-20' : 'h-14')} />
          <div data-hours className="flex flex-col">
            {hours.map((hour) => (
              <div key={hour} className="relative h-12">
                {hour === 0 ? null : (
                  <span className="absolute top-0 right-1.5 -translate-y-1/2 text-xs text-text-muted">
                    {clock(hour * 60)}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
        {days.map((day) => {
          const isToday = day === today
          const weekday = asWeekday(weekdayOf(day))
          const dayItems = inView.filter(
            (item) =>
              item.end > instantOf(day, 0, venue.timeZone) &&
              item.start < instantOf(addDays(day, 1), 0, venue.timeZone),
          )
          return (
            <div key={day} className="flex flex-1 flex-col border-l border-border first:border-l-0">
              <div
                className={cn(
                  'sticky top-0 z-20 flex flex-col border-b border-border bg-surface',
                  names ? 'h-20' : 'h-14',
                )}
              >
                <button
                  type="button"
                  className="flex h-14 w-full shrink-0 items-center justify-center gap-2 hover:bg-surface-muted"
                  onClick={() => {
                    onDay(day)
                  }}
                >
                  <span className="text-xs font-semibold text-text-muted uppercase">
                    <FormattedMessage id={`weekday.short.${weekday}`} />
                  </span>
                  <span
                    className={cn(
                      'flex size-8 items-center justify-center rounded-full text-base font-semibold',
                      isToday && 'bg-action text-on-action',
                    )}
                  >
                    {Number(day.slice(8))}
                  </span>
                  <span className="sr-only">
                    <FormattedMessage id="venue.agenda.openDay" />
                  </span>
                </button>
                {names ? (
                  <div className="flex min-h-0 flex-1">
                    {lanes.map((court) => (
                      <span
                        key={court?.id ?? 'none'}
                        className={cn(
                          'w-0 flex-1 truncate border-l border-border px-1 text-center text-xs leading-6 text-text-muted first:border-l-0',
                          dense ? 'min-w-16' : 'min-w-28',
                        )}
                      >
                        {court?.name ?? <FormattedMessage id="venue.agenda.noCourt" />}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
              <div className="flex">
                {lanes.map((court) => (
                  <Lane
                    key={court?.id ?? 'none'}
                    venue={venue}
                    day={day}
                    court={court}
                    dense={days.length > 1}
                    items={dayItems.filter((item) => item.courtId === court?.id)}
                    now={now}
                    canBook={canBook}
                    look={look}
                    onPick={onPick}
                    onOpen={onOpen}
                  />
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
