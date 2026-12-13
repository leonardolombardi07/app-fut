import {
  SessionName,
  mainSlot,
  placeList,
  sessionPlaces,
  soleCourtSize,
  storedUses,
  parseCentavos,
  slotMinutes,
  type Group,
  type MatchLength,
  type Session,
  type UsualSlot,
  type Venue,
  type VenueUse,
  addDays,
  groupTimeZone,
  instantOf,
  zoned,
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
import { createSession, useGroupDays, useNow, useGroupVenues } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { fromWallClock, wallClockIn } from '@/lib/local-time'
import { dot, space } from '@/lib/punctuation'
import { asWeekday } from '@/lib/weekday'
import { DurationField } from './duration-field'
import { sizeApartWarning } from './size-apart'
import { VenueUsesField } from './places/venue-uses-field'
import { WhileOpen } from '@/components/ui/sheet'
import { SourceCarousel } from './source-carousel'

/**
 * The next time a usual day comes round on the group's clock. The drawer never
 * proposes a second pelada for a day already scheduled.
 */
function nextStartOf(
  slot: Pick<UsualSlot, 'weekday' | 'startTime'>,
  taken: ReadonlySet<string>,
  timeZone: string,
): { day: string; time: string; at: number } {
  const [hours = 21, minutes = 0] = slot.startTime.split(':').map(Number)
  const minute = hours * 60 + minutes
  const now = Date.now()
  const today = zoned(now, timeZone)
  let day = addDays(today.day, (slot.weekday - today.weekday + 7) % 7)
  if (day === today.day && instantOf(day, minute, timeZone) <= now) day = addDays(day, 7)
  while (taken.has(day)) day = addDays(day, 7)
  return {
    day,
    time: `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`,
    at: instantOf(day, minute, timeZone),
  }
}

function takenStarts(sessions: readonly Session[], timeZone: string): Set<string> {
  return new Set(
    sessions
      .filter((session) => session.status === 'scheduled' || session.status === 'live')
      .map((session) => wallClockIn(session.startsAt, timeZone).day),
  )
}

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

type Source = { kind: 'usual'; slot: UsualSlot } | { kind: 'past'; session: Session }

function sourceKey(source: Source): string {
  return source.kind === 'usual' ? `usual:${source.slot.id}` : `past:${source.session.id}`
}

/** `follow`: the team size decides. */
type Places = { kind: 'follow' } | { kind: 'set'; places: number } | { kind: 'open' }

type Draft = {
  day: string
  time: string
  /** The main venue first; its first court is the day's default, where each match starts. */
  places: VenueUse[]
  size: number | undefined
  /**
   * The team size is the usual day's own number, not its court's: a change of
   * place keeps it.
   */
  keepSize: boolean
  /** How long it lasts, in minutes. Absent: still to be chosen. */
  length: number | undefined
  matchMinutes: MatchLength
  capacity: Places
  cost: string
  name: string
}

/** One per distinct way of playing. */
function pastSources(sessions: readonly Session[], timeZone: string): Session[] {
  const seen = new Set<string>()
  const sources: Session[] = []
  for (const session of sessions) {
    if (session.status === 'cancelled') continue
    const start = wallClockIn(session.startsAt, timeZone)
    const signature = [
      start.weekday,
      start.time,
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
 * A usual day takes its court, else the court last played on at its venue,
 * else the venue's first. A past pelada gives everything but its name and its
 * date.
 */
function draftFrom(
  source: Source,
  context: { group: Group; sessions: readonly Session[]; venues: readonly Venue[] },
  name: string,
): Draft {
  const timeZone = groupTimeZone(context.group)
  if (source.kind === 'past') {
    const { session } = source
    const was = wallClockIn(session.startsAt, timeZone)
    const start = nextStartOf(
      { weekday: was.weekday, startTime: was.time },
      takenStarts(context.sessions, timeZone),
      timeZone,
    )
    return {
      day: start.day,
      time: start.time,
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
      keepSize: false,
      length: session.durationMinutes,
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
  const start = nextStartOf(slot, takenStarts(context.sessions, timeZone), timeZone)
  const last = context.sessions.find(
    (session) => session.venueId === slot.venueId && session.courtId !== undefined,
  )
  const venue = context.venues.find((row) => row.id === slot.venueId)
  const courtId = slot.courtId ?? last?.courtId ?? venue?.courts[0]?.id
  return {
    day: start.day,
    time: start.time,
    places: [{ venueId: slot.venueId, courtIds: courtId === undefined ? [] : [courtId] }],
    /* The day's own number a side, else its one court's (read when shown). */
    size: slot.playersPerTeam,
    keepSize: slot.playersPerTeam !== undefined,
    length: slotMinutes(slot),
    matchMinutes: usualMinutes(context.sessions),
    capacity: { kind: 'follow' },
    cost: '',
    name,
  }
}

/** Closed, it costs the screen nothing. */
export function ScheduleSheet(props: ComponentProps<typeof ScheduleSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <ScheduleSheetContent {...props} />
    </WhileOpen>
  )
}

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
  const days = useGroupDays(group.id)
  /* Only its organizers schedule, who read the group whole: a face, without usual days, has nothing here. */
  const main = mainSlot(group)
  /*
   * The drawer's defaults are fixed when it opens, so it waits for the latest
   * days: one question per group, kept, which the group's screens have usually
   * asked already.
   */
  if (main === undefined || days.status === 'waiting') return null
  return (
    <ScheduleDrawer
      key={key}
      group={group}
      sessions={days.sessions}
      mainDay={main}
      open={open}
      onOpenChange={onOpenChange}
    />
  )
}

function ScheduleDrawer({
  group,
  sessions,
  mainDay,
  open,
  onOpenChange,
}: {
  group: Group
  /** Its latest days, newest first, as every default here reads them. */
  sessions: readonly Session[]
  /** Its main usual day: where a group with no day of its own yet starts from. */
  mainDay: UsualSlot
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const navigate = useNavigate()
  const at = useNow()
  const formId = useId()
  const venues = useGroupVenues(group.id)
  const timeZone = groupTimeZone(group)
  const sources = useMemo((): Source[] => {
    const taken = takenStarts(sessions, timeZone)
    const usual = [...(group.slots ?? [])]
      .map((slot) => ({ slot, at: nextStartOf(slot, taken, timeZone).at }))
      .sort((a, b) => a.at - b.at)
      .map(({ slot }): Source => ({ kind: 'usual', slot }))
    const past = pastSources(
      sessions.filter((session) => session.startsAt <= new Date().toISOString()),
      timeZone,
    )
    return [...usual, ...past.map((session): Source => ({ kind: 'past', session }))]
  }, [group.slots, sessions, timeZone])
  const context = { group, sessions, venues }
  const [first] = sources
  /* Fixed when the drawer opens: the day it starts from does not move while filling it in. */
  const [chosen, setChosen] = useState(() => (first === undefined ? '' : sourceKey(first)))
  const [draft, setDraft] = useState<Draft>(() =>
    draftFrom(first ?? { kind: 'usual', slot: mainDay }, context, ''),
  )
  const [showErrors, setShowErrors] = useState(false)
  const [saving, setSaving] = useState(false)

  const [main] = draft.places
  const mainCourtId = main?.courtIds[0]
  /*
   * Unless the draft has one, the team size is that of the one court chosen;
   * with several or none, it starts empty and must be given.
   */
  const size = draft.size ?? soleCourtSize(draft.places, venues)
  const sizeWarning = sizeApartWarning(intl, size, draft.places, venues)
  const limited = draft.capacity.kind !== 'open'
  /* Two reserves over two full teams, following the size until set. */
  const capacity =
    draft.capacity.kind === 'open'
      ? undefined
      : draft.capacity.kind === 'set'
        ? draft.capacity.places
        : size === undefined
          ? undefined
          : size * 2 + 2
  const startsAt = fromWallClock(draft.day, draft.time, timeZone)
  const whenValid = startsAt !== undefined && Date.parse(startsAt) > Date.parse(at)
  const cost = draft.cost.trim() === '' ? 0 : parseCentavos(draft.cost)
  const costValid = cost !== undefined

  function change(next: Partial<Draft>): void {
    setDraft((current) => ({ ...current, ...next }))
  }

  async function submit(): Promise<void> {
    if (
      !whenValid ||
      cost === undefined ||
      main === undefined ||
      size === undefined ||
      draft.length === undefined ||
      (limited && capacity === undefined)
    ) {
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
      durationMinutes: draft.length,
      ...(capacity === undefined ? {} : { capacity }),
      courtCost: cost,
    })
    setSaving(false)
    if (created === undefined) return
    onOpenChange(false)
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

        {/* A phone's native date and time boxes do not fit side by side. */}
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
            <div className="@sm:col-span-2">
              <DurationField
                label={intl.formatMessage({ id: 'schedule.length' })}
                help={intl.formatMessage({ id: 'schedule.length.help' })}
                minutes={draft.length}
                testId="schedule-length"
                onChange={(length) => {
                  change({ length })
                }}
              />
              {showErrors && draft.length === undefined ? (
                <p role="alert" className="mt-1 text-sm text-danger">
                  <FormattedMessage id="schedule.length.error" />
                </p>
              ) : null}
            </div>
          </div>
        </div>
        {showErrors && !whenValid ? (
          <p role="alert" className="-mt-3 text-sm text-danger">
            <FormattedMessage id="schedule.error" />
          </p>
        ) : null}
        <VenueUsesField
          groupId={group.id}
          value={draft.places}
          onChange={(places) => {
            /* Another court, another usual size, unless the usual day said its own. */
            change(draft.keepSize ? { places } : { places, size: undefined })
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
            {...(sizeWarning === undefined ? {} : { warning: sizeWarning })}
            testId="schedule-size"
            onValueChange={(next) => {
              change({ size: next, keepSize: true })
            }}
          />
          {showErrors && size === undefined ? (
            <p role="alert" className="-mt-2 text-sm text-danger">
              <FormattedMessage id="schedule.size.error" />
            </p>
          ) : null}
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
            checked={limited}
            onCheckedChange={(limited) => {
              change({ capacity: limited ? { kind: 'follow' } : { kind: 'open' } })
            }}
          />
          {!limited ? null : (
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
