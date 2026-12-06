import {
  SessionName,
  mainSlot,
  placeList,
  placePlay,
  sessionPlaces,
  storedUses,
  parseCentavos,
  type Group,
  type MatchLength,
  type Session,
  type UsualSlot,
  type Venue,
  type VenueUse,
} from '@repo/domain'
import { useNavigate } from '@tanstack/react-router'
import { useId, useMemo, useState, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Drawer, useOpenKey } from '@/components/ui/drawer'
import { FieldHelp, TextField } from '@/components/ui/field'
import { Stepper } from '@/components/ui/stepper'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/cn'
import { createSession, useNow, useSessions, useVenues } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { fromLocal, localDay, localTime } from '@/lib/local-time'
import { dot, space } from '@/lib/punctuation'
import { asWeekday } from '@/lib/weekday'
import { VenueUsesField } from './places/venue-uses-field'
import { WhileOpen } from '@/components/ui/sheet'
import { SourceCarousel } from './source-carousel'

/**
 * When a weekday and time next come round, not counting one that has started
 * nor a day the group already has a pelada on: the drawer never proposes a
 * second pelada for a day already scheduled.
 */
function nextStartOf(
  slot: Pick<UsualSlot, 'weekday' | 'startTime'>,
  taken: ReadonlySet<string>,
): Date {
  const [hours = 21, minutes = 0] = slot.startTime.split(':').map(Number)
  const start = new Date()
  start.setHours(hours, minutes, 0, 0)
  let daysAhead = (slot.weekday - start.getDay() + 7) % 7
  if (daysAhead === 0 && start.getTime() <= Date.now()) daysAhead = 7
  start.setDate(start.getDate() + daysAhead)
  while (taken.has(localDay(start))) start.setDate(start.getDate() + 7)
  return start
}

/** The days the group already has a pelada ahead on, to skip when proposing one. */
function takenStarts(sessions: readonly Session[]): Set<string> {
  return new Set(
    sessions
      .filter((session) => session.status === 'scheduled' || session.status === 'live')
      .map((session) => localDay(new Date(session.startsAt))),
  )
}

/** The match length most recent sessions used, else ten minutes. */
function usualMinutes(sessions: readonly Session[]): MatchLength {
  const counts = new Map<MatchLength, number>()
  for (const session of sessions.slice(0, 6)) {
    counts.set(session.matchMinutes, (counts.get(session.matchMinutes) ?? 0) + 1)
  }
  const [usual] = [...counts].sort((a, b) => b[1] - a[1])
  return usual === undefined ? 10 : usual[0]
}

/** Centavos as the organizer types them: "150,00". */
function moneyText(amount: number): string {
  return `${String(Math.floor(amount / 100))},${String(amount % 100).padStart(2, '0')}`
}

/** What a new pelada can start from: one of the group's usual days, or one already played. */
type Source = { kind: 'usual'; slot: UsualSlot } | { kind: 'past'; session: Session }

function sourceKey(source: Source): string {
  return source.kind === 'usual' ? `usual:${source.slot.id}` : `past:${source.session.id}`
}

/**
 * How many places: following the team size until set, a number set by hand, or
 * no limit at all.
 */
type Places = { kind: 'follow' } | { kind: 'set'; places: number } | { kind: 'open' }

/** The pelada as it is being filled in. Size and capacity follow the court until set. */
type Draft = {
  day: string
  time: string
  /**
   * Where: the main venue first, each with the courts used there. The first
   * court of the main venue is the day's default, where each match starts.
   */
  places: VenueUse[]
  size: number | undefined
  matchMinutes: MatchLength
  capacity: Places
  cost: string
  name: string
}

/** Past sessions worth starting from: newest first, one per distinct way of playing. */
function pastSources(sessions: readonly Session[]): Session[] {
  const seen = new Set<string>()
  const sources: Session[] = []
  for (const session of sessions) {
    if (session.status === 'cancelled') continue
    const start = new Date(session.startsAt)
    const signature = [
      start.getDay(),
      localTime(start),
      session.venueId,
      session.courtId ?? '',
      (session.places ?? []).map((use) => `${use.venueId}:${use.courtIds.join('+')}`).join(','),
      session.playersPerTeam,
      session.matchMinutes ?? '',
      session.capacity,
      session.courtCost,
    ].join('|')
    if (seen.has(signature)) continue
    seen.add(signature)
    sources.push(session)
    if (sources.length === 3) break
  }
  return sources
}

/**
 * The draft a source gives. A usual day takes its court, else the court last
 * played on at its venue, else one of the group's format there. A past pelada
 * gives everything but its name and its date: the date is the next time its
 * weekday and hour come round.
 */
function draftFrom(
  source: Source,
  context: { group: Group; sessions: readonly Session[]; venues: readonly Venue[] },
  name: string,
): Draft {
  if (source.kind === 'past') {
    const { session } = source
    const was = new Date(session.startsAt)
    const start = nextStartOf(
      { weekday: was.getDay(), startTime: localTime(was) },
      takenStarts(context.sessions),
    )
    return {
      day: localDay(start),
      time: localTime(start),
      places: placeList(sessionPlaces(session)).map((use) =>
        /* The main venue's default court comes first, as it is read back. */
        use.venueId === session.venueId && session.courtId !== undefined
          ? {
              venueId: use.venueId,
              courtIds: [session.courtId, ...use.courtIds.filter((id) => id !== session.courtId)],
            }
          : use,
      ),
      size: session.playersPerTeam,
      matchMinutes: session.matchMinutes,
      capacity:
        session.capacity === undefined
          ? { kind: 'open' }
          : { kind: 'set', places: session.capacity },
      cost: session.courtCost > 0 ? moneyText(session.courtCost) : '',
      name,
    }
  }
  const { slot } = source
  const start = nextStartOf(slot, takenStarts(context.sessions))
  const last = context.sessions.find(
    (session) => session.venueId === slot.venueId && session.courtId !== undefined,
  )
  const venue = context.venues.find((row) => row.id === slot.venueId)
  /* The usual day's court, else the one last played on there, else the venue's first. */
  const courtId = slot.courtId ?? last?.courtId ?? venue?.courts[0]?.id
  return {
    day: localDay(start),
    time: localTime(start),
    places: [{ venueId: slot.venueId, courtIds: courtId === undefined ? [] : [courtId] }],
    size: undefined,
    matchMinutes: usualMinutes(context.sessions),
    capacity: { kind: 'follow' },
    cost: '',
    name,
  }
}

/** Drawn only while open or closing: closed, it costs the screen nothing. */
export function ScheduleSheet(props: ComponentProps<typeof ScheduleSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <ScheduleSheetContent {...props} />
    </WhileOpen>
  )
}

/**
 * Schedule a pelada: a drawer that opens filled in with the group's usual day
 * that comes round first. Starting from another usual day or from a past
 * pelada copies its place, its hour and how it was played.
 */
function ScheduleSheetContent({
  group,
  open,
  onOpenChange,
}: {
  group: Group
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const key = useOpenKey(open)
  return <ScheduleDrawer key={key} group={group} open={open} onOpenChange={onOpenChange} />
}

function ScheduleDrawer({
  group,
  open,
  onOpenChange,
}: {
  group: Group
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const navigate = useNavigate()
  const at = useNow()
  const formId = useId()
  const venues = useVenues()
  const stored = useSessions(group.id)
  /* Newest first, as every default here reads them. */
  const sessions = useMemo(
    () => [...stored].sort((a, b) => b.startsAt.localeCompare(a.startsAt)),
    [stored],
  )
  /* The usual days in the order they come round, then what was played lately. */
  const sources = useMemo((): Source[] => {
    const usual = [...group.slots]
      .map((slot) => ({ slot, at: nextStartOf(slot, takenStarts(sessions)).getTime() }))
      .sort((a, b) => a.at - b.at)
      .map(({ slot }): Source => ({ kind: 'usual', slot }))
    const past = pastSources(
      sessions.filter((session) => session.startsAt <= new Date().toISOString()),
    )
    return [...usual, ...past.map((session): Source => ({ kind: 'past', session }))]
  }, [group.slots, sessions])
  const context = { group, sessions, venues }
  const [first] = sources
  /* Fixed when the drawer opens: the day it starts from does not move while filling it in. */
  const [chosen, setChosen] = useState(() => (first === undefined ? '' : sourceKey(first)))
  const [draft, setDraft] = useState<Draft>(() =>
    draftFrom(first ?? { kind: 'usual', slot: group.slots[0] }, context, ''),
  )
  const [showErrors, setShowErrors] = useState(false)
  const [saving, setSaving] = useState(false)

  const [main] = draft.places
  const mainCourtId = main?.courtIds[0]
  /* The team size is the court's: the one picked, else the group's usual one. */
  const size =
    draft.size ??
    placePlay(
      [
        ...(main === undefined ? [] : [{ venueId: main.venueId, courtId: mainCourtId }]),
        mainSlot(group),
      ],
      venues,
    ).playersPerTeam
  /* Two reserves over two full teams, following the size until set. */
  const capacity =
    draft.capacity.kind === 'open'
      ? undefined
      : draft.capacity.kind === 'set'
        ? draft.capacity.places
        : size * 2 + 2
  const startsAt = fromLocal(draft.day, draft.time)
  const whenValid = startsAt !== undefined && Date.parse(startsAt) > Date.parse(at)
  const cost = draft.cost.trim() === '' ? 0 : parseCentavos(draft.cost)
  const costValid = cost !== undefined

  function change(next: Partial<Draft>): void {
    setDraft((current) => ({ ...current, ...next }))
  }

  async function submit(): Promise<void> {
    if (!whenValid || cost === undefined || main === undefined) {
      setShowErrors(true)
      return
    }
    const uses = storedUses({
      main: { venueId: main.venueId, courtId: mainCourtId },
      uses: draft.places,
    })
    const named = SessionName.safeParse(draft.name)
    setSaving(true)
    const created = await createSession({
      groupId: group.id,
      ...(named.success ? { name: named.data } : {}),
      venueId: main.venueId,
      ...(mainCourtId === undefined ? {} : { courtId: mainCourtId }),
      ...(uses.length === 0 ? {} : { places: uses }),
      playersPerTeam: size,
      matchMinutes: draft.matchMinutes,
      startsAt,
      ...(capacity === undefined ? {} : { capacity }),
      courtCost: cost,
    })
    setSaving(false)
    if (created === undefined) return
    onOpenChange(false)
    /* What comes next (who plays, the teams, the court) is done on the pelada's own page. */
    void navigate({ to: '/app/pelada/$sessionId', params: { sessionId: created } })
  }

  function sourceLabel(source: Source): { title: string; place: string } {
    function venueOf(venueId: Venue['id']): string {
      return venues.find((venue) => venue.id === venueId)?.name ?? ''
    }
    if (source.kind === 'usual') {
      return {
        title: intl.formatMessage(
          { id: 'create.session.from.usual' },
          {
            weekday: intl.formatMessage({ id: `weekday.short.${asWeekday(source.slot.weekday)}` }),
            time: source.slot.startTime,
          },
        ),
        place: venueOf(source.slot.venueId),
      }
    }
    const { session } = source
    const others = (session.places ?? []).filter((use) => use.venueId !== session.venueId).length
    return {
      title:
        session.name === undefined
          ? intl.formatMessage(
              { id: 'create.session.from.past' },
              { date: format.date(session.startsAt) },
            )
          : intl.formatMessage({ id: 'create.session.from.pastNamed' }, { name: session.name }),
      place: [
        `${format.weekday(session.startsAt)}${space}${format.time(session.startsAt)}`,
        others === 0
          ? venueOf(session.venueId)
          : intl.formatMessage(
              { id: 'places.firstAndMore' },
              { venue: venueOf(session.venueId), count: others },
            ),
      ].join(dot),
    }
  }

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'schedule.title' })}
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId="schedule-sheet"
      footer={
        <Button
          type="submit"
          form={formId}
          fullWidth
          pending={saving}
          data-testid="schedule-submit"
        >
          <FormattedMessage id="schedule.submit" />
        </Button>
      }
    >
      <form
        id={formId}
        className="flex flex-col gap-5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        {sources.length > 1 ? (
          <div className="flex flex-col gap-3">
            {(['usual', 'past'] as const).map((kind) => {
              const row = sources.filter((source) => source.kind === kind)
              if (row.length === 0) return null
              return (
                <SourceCarousel
                  key={kind}
                  title={<FormattedMessage id={`create.session.from.${kind}Title`} />}
                  count={row.length}
                >
                  {row.map((source) => {
                    const id = sourceKey(source)
                    const label = sourceLabel(source)
                    const active = id === chosen
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={active}
                        data-testid={`schedule-from-${kind}`}
                        onClick={() => {
                          setChosen(id)
                          setDraft(draftFrom(source, context, draft.name))
                        }}
                        className={cn(
                          'flex min-h-16 w-56 shrink-0 snap-start flex-col justify-center gap-0.5 rounded-xl border-2 px-4 py-3 text-left transition-colors',
                          active ? 'border-text' : 'border-border hover:border-text-muted',
                        )}
                      >
                        <span className="truncate text-sm font-semibold first-letter:uppercase">
                          {label.title}
                        </span>
                        <span className="truncate text-sm text-text-muted first-letter:uppercase">
                          {label.place}
                        </span>
                      </button>
                    )
                  })}
                </SourceCarousel>
              )
            })}
          </div>
        ) : null}

        {/*
          A phone's native date and time boxes do not fit side by side: each
          takes the whole row there, and they pair up once the drawer is wide.
        */}
        <div className="@container">
          <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2">
            <TextField
              label={intl.formatMessage({ id: 'create.session.day' })}
              required
              type="date"
              value={draft.day}
              {...(startsAt === undefined ? {} : { hint: format.day(startsAt) })}
              onChange={(event) => {
                change({ day: event.target.value })
              }}
              data-testid="schedule-day"
            />
            <TextField
              label={intl.formatMessage({ id: 'create.session.time' })}
              required
              type="time"
              value={draft.time}
              onChange={(event) => {
                change({ time: event.target.value })
              }}
              data-testid="schedule-time"
            />
          </div>
        </div>
        {showErrors && !whenValid ? (
          <p role="alert" className="-mt-3 text-sm text-danger">
            <FormattedMessage id="schedule.error" />
          </p>
        ) : null}
        {/* The main place and its court, then any other court or venue the day also uses. */}
        <VenueUsesField
          groupId={group.id}
          value={draft.places}
          onChange={(places) => {
            /* Another court, another usual size. */
            change({ places, size: undefined })
          }}
          label={intl.formatMessage({ id: 'places.picker.label' })}
          help={intl.formatMessage({ id: 'places.session.help' })}
          main={intl.formatMessage({ id: 'places.isDefault' })}
          {...(showErrors && main === undefined
            ? { error: intl.formatMessage({ id: 'places.session.required' }) }
            : {})}
          testId="schedule-place"
        />

        <section className="flex flex-col gap-3 border-t border-border pt-4">
          <div className="flex items-center gap-1">
            <h3 className="text-sm font-semibold">
              <FormattedMessage id="create.session.rules" />
            </h3>
            <FieldHelp
              label={intl.formatMessage({ id: 'create.session.rules' })}
              help={intl.formatMessage({ id: 'rules.defaults' })}
            />
          </div>
          <Stepper
            label={intl.formatMessage({ id: 'rules.size.default' })}
            help={intl.formatMessage({ id: 'rules.size.help' })}
            required
            decreaseLabel={intl.formatMessage({ id: 'team.size.less' })}
            increaseLabel={intl.formatMessage({ id: 'team.size.more' })}
            min={2}
            max={11}
            value={size}
            testId="schedule-size"
            onValueChange={(next) => {
              change({ size: next })
            }}
          />
          <Switch
            label={intl.formatMessage({ id: 'rules.timed' })}
            help={intl.formatMessage({ id: 'rules.timed.help' })}
            checked={draft.matchMinutes !== null}
            onCheckedChange={(timed) => {
              change({ matchMinutes: timed ? (usualMinutes(sessions) ?? 10) : null })
            }}
          />
          {draft.matchMinutes === null ? null : (
            <Stepper
              label={intl.formatMessage({ id: 'rules.minutes.default' })}
              help={intl.formatMessage({ id: 'rules.minutes.help' })}
              required
              decreaseLabel={intl.formatMessage({ id: 'create.session.minutes.less' })}
              increaseLabel={intl.formatMessage({ id: 'create.session.minutes.more' })}
              min={1}
              max={90}
              value={draft.matchMinutes}
              testId="schedule-minutes"
              onValueChange={(next) => {
                change({ matchMinutes: next })
              }}
            />
          )}
        </section>

        <section className="flex flex-col gap-3 border-t border-border pt-4">
          <h3 className="text-sm font-semibold">
            <FormattedMessage id="create.session.details" />
          </h3>
          <Switch
            label={intl.formatMessage({ id: 'create.session.capacity.limited' })}
            help={intl.formatMessage({ id: 'rules.capacity.limited.help' })}
            checked={capacity !== undefined}
            onCheckedChange={(limited) => {
              change({ capacity: limited ? { kind: 'follow' } : { kind: 'open' } })
            }}
          />
          {capacity === undefined ? null : (
            <Stepper
              label={intl.formatMessage({ id: 'schedule.capacity' })}
              help={intl.formatMessage({ id: 'create.session.capacity.help' })}
              required
              decreaseLabel={intl.formatMessage({ id: 'create.session.capacity.less' })}
              increaseLabel={intl.formatMessage({ id: 'create.session.capacity.more' })}
              min={2}
              max={99}
              value={capacity}
              testId="schedule-capacity"
              onValueChange={(next) => {
                change({ capacity: { kind: 'set', places: next } })
              }}
            />
          )}
          <TextField
            label={intl.formatMessage({ id: 'create.session.cost' })}
            help={intl.formatMessage({ id: 'create.session.cost.help' })}
            inputMode="decimal"
            placeholder="0,00"
            value={draft.cost}
            onChange={(event) => {
              change({ cost: event.target.value })
            }}
            data-testid="schedule-cost"
            {...(showErrors && !costValid
              ? { error: intl.formatMessage({ id: 'create.session.cost.error' }) }
              : {})}
          />
          <TextField
            label={intl.formatMessage({ id: 'schedule.name' })}
            help={intl.formatMessage({ id: 'schedule.nameHint' })}
            value={draft.name}
            maxLength={60}
            onChange={(event) => {
              change({ name: event.target.value })
            }}
            data-testid="schedule-name"
          />
        </section>
      </form>
    </Drawer>
  )
}
