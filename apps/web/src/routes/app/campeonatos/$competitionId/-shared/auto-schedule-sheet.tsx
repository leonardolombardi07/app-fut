import {
  ClockTime,
  LocalDateTime,
  PlayTime,
  allowedGameDays,
  clashesOf,
  gameDateProblem,
  gameDayProblem,
  localClockOf,
  planOf,
  proposeSchedule,
  settingsOf,
  slotsOf,
  withPlacements,
  type Court,
  type CourtId,
  type Competition,
  type Group,
  type LeftReason,
  type Match,
  type MatchId,
  type Placement,
} from '@repo/domain'
import { CalendarClock, Plus, RotateCcw, Trash2, TriangleAlert } from 'lucide-react'
import { useMemo, useState, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { Combobox } from '@/components/ui/combobox'
import { FieldHelp, TextField } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import { ClashText } from '@/lib/competition/clash-text'
import { type Championship } from '@/lib/competition/use-championship'
import { changeSettings, planGames, useGroups, useNow } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { fromLocal, localDay, localTime } from '@/lib/local-time'
import { dot, space, versus } from '@/lib/punctuation'
import { teamNameById, useTeamName } from '@/lib/team-label'
import { asWeekday } from '@/lib/weekday'
import { useScheduleCourts } from './court-hours'
import { useDatesText } from './dates-text'
import { TeamMark } from './team-mark'

/** Drawn only while open or closing: closed, it costs the screen nothing. */
export function AutoScheduleSheet(props: ComponentProps<typeof AutoScheduleSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <AutoScheduleSheetContent {...props} />
    </WhileOpen>
  )
}

/** The most games one apply sends at once: `planMatches` takes 200. */
const batch = 200

const weekdays = [0, 1, 2, 3, 4, 5, 6] as const

/** A time some minutes later, kept within the day. */
function later(time: string, minutes: number): string {
  const total = Math.min(
    Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) + minutes,
    23 * 60 + 59,
  )
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

/** The group's usual days, each three hours from its start; else Saturday morning. */
function usualTimes(group: Group | undefined): PlayTime[] {
  const times = (group?.slots ?? []).flatMap((slot) => {
    const parsed = PlayTime.safeParse({
      weekday: slot.weekday,
      from: slot.startTime,
      to: later(slot.startTime, 180),
    })
    return parsed.success ? [parsed.data] : []
  })
  const unique = times.filter(
    (time, index) =>
      times.findIndex((other) => other.weekday === time.weekday && other.from === time.from) ===
      index,
  )
  return unique.length > 0 ? unique : [{ weekday: 6, from: '09:00', to: '13:00' }]
}

/** One span of play as edited: its id keeps its row when another is taken out. */
type TimeRow = PlayTime & { id: number }

/** What the organizer changed in the proposal: a game moved by hand, or left out. */
type Override = { kind: 'moved'; placement: Placement } | { kind: 'dropped' }

/**
 * Schedule the games that have no date (C13.14): the organizer says on which
 * days and hours they play, from what day and time on, how long a game takes,
 * the courts and how many games a team plays a day; the app proposes a date,
 * a time and a court for each, between the championship's start and end and
 * while the venue is open, with no court or team in two games at once. Each
 * game can be moved or left out before it is applied as plans. What does not
 * fit stays in the tray, and the sheet says why. Opened on one round, it is
 * how a postponed round is scheduled again automatically (C16.15).
 */
function AutoScheduleSheetContent({
  open,
  onOpenChange,
  championship,
  courts,
  waiting,
  initialRound,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  championship: Championship
  /** The courts in use, named with their venue when there is more than one. */
  courts: readonly Court[]
  /** Games without a date, in round order. */
  waiting: readonly Match[]
  /** The round it opens on, when it was opened from one; else every game waiting. */
  initialRound?: number | undefined
}) {
  const intl = useIntl()
  const format = useFormat()
  const teamName = useTeamName()
  const at = useNow()
  const groups = useGroups()
  const { competition, teams, matches } = championship
  const group = groups.find((row) => row.id === competition.groupId)
  const allowed = allowedGameDays(competition)
  const today = localDay(new Date(at))
  const rounds = [
    ...new Set(
      waiting.flatMap((match) =>
        match.context.kind === 'competition' ? [match.context.round] : [],
      ),
    ),
  ].sort((a, b) => a - b)

  const scheduleCourts = useScheduleCourts(competition)
  const period = useDatesText(competition)
  const [round, setRound] = useState<string>(() =>
    initialRound !== undefined && rounds.includes(initialRound) ? String(initialRound) : 'all',
  )
  const [times, setTimes] = useState<TimeRow[]>(() =>
    usualTimes(group).map((time, id) => ({ ...time, id })),
  )
  const [from, setFrom] = useState(() =>
    today < allowed.min ? allowed.min : today > allowed.max ? allowed.max : today,
  )
  /* On the first day, from the hour the championship starts; on any other, from its first minute. */
  const [fromTime, setFromTime] = useState(() =>
    from === allowed.min ? localClockOf(competition.startsAt) : '00:00',
  )
  const [minutes, setMinutes] = useState(competition.matchMinutes)
  const [perDay, setPerDay] = useState(1)
  const [chosen, setChosen] = useState<ReadonlySet<CourtId>>(
    () => new Set(courts.map((court) => court.id)),
  )
  const [overrides, setOverrides] = useState<ReadonlyMap<MatchId, Override>>(new Map())
  const [editing, setEditing] = useState<MatchId>()
  const [saving, setSaving] = useState(false)

  const games = waiting.filter(
    (match) =>
      round === 'all' ||
      (match.context.kind === 'competition' && String(match.context.round) === round),
  )
  const validTimes = times.flatMap((time) => {
    const parsed = PlayTime.safeParse(time)
    return parsed.success ? [parsed.data] : []
  })
  const typedFrom = LocalDateTime.safeParse(`${from}T${fromTime}`)
  const fromAt =
    typedFrom.success && gameDayProblem(competition, from) === undefined
      ? typedFrom.data
      : undefined
  const fromValid = fromAt !== undefined

  const proposal = useMemo(() => {
    const moved = games.flatMap((match) => {
      const override = overrides.get(match.id)
      return override?.kind === 'moved' ? [override.placement] : []
    })
    const toPlace = games.filter((match) => !overrides.has(match.id))
    const taken = slotsOf(withPlacements(matches, moved), minutes)
    const proposed =
      fromAt !== undefined && validTimes.length > 0
        ? proposeSchedule({
            competition,
            games: toPlace,
            taken,
            courts: scheduleCourts(courts.filter((court) => chosen.has(court.id))),
            times: validTimes,
            from: fromAt,
            minutes,
            perTeamPerDay: perDay,
          })
        : {
            placements: [],
            left: toPlace.map((match) => ({ match, reason: 'noTime' as const })),
          }
    const placements = [...moved, ...proposed.placements].sort((a, b) =>
      a.scheduledAt.localeCompare(b.scheduledAt),
    )
    /* Checked as they would stand once applied: warnings, as on the schedule itself. */
    const clashes = clashesOf(slotsOf(withPlacements(matches, placements), minutes), competition)
    return { placements, left: proposed.left, clashes }
  }, [
    games,
    overrides,
    matches,
    minutes,
    fromAt,
    validTimes,
    competition,
    courts,
    scheduleCourts,
    chosen,
    perDay,
  ])

  const dropped = games.filter((match) => overrides.get(match.id)?.kind === 'dropped')
  const outside = proposal.placements.some(
    (placement) => gameDateProblem(competition, placement.scheduledAt) !== undefined,
  )
  const byId = new Map(games.map((match) => [match.id, match]))
  const days = new Map<string, Placement[]>()
  for (const placement of proposal.placements) {
    const day = localDay(new Date(placement.scheduledAt))
    days.set(day, [...(days.get(day) ?? []), placement])
  }

  function gameName(match: Match): string {
    return [
      teamNameById(teamName, teams, match.homeTeamId),
      versus,
      teamNameById(teamName, teams, match.awayTeamId),
    ].join(space)
  }

  function courtName(courtId: CourtId | null): string | undefined {
    return courts.find((court) => court.id === courtId)?.name
  }

  function override(matchId: MatchId, next: Override | undefined): void {
    const copy = new Map(overrides)
    if (next === undefined) copy.delete(matchId)
    else copy.set(matchId, next)
    setOverrides(copy)
  }

  function setTime(next: TimeRow): void {
    setTimes(times.map((time) => (time.id === next.id ? next : time)))
  }

  async function apply(): Promise<void> {
    setSaving(true)
    const plans = proposal.placements.flatMap((placement) => {
      const match = byId.get(placement.matchId)
      return match
        ? [
            {
              matchId: match.id,
              after: {
                ...planOf(match),
                scheduledAt: placement.scheduledAt,
                courtId: placement.courtId,
                postponed: null,
              },
            },
          ]
        : []
    })
    /*
     * The time a game holds a court is the championship's own setting: saved
     * with the plan, so the schedule checks the games as they were placed.
     */
    const before = settingsOf(competition)
    let ok = await changeSettings({
      competitionId: competition.id,
      before,
      after: { ...before, matchMinutes: minutes },
    })
    for (let start = 0; ok && start < plans.length; start += batch) {
      ok = await planGames({
        competitionId: competition.id,
        plans: plans.slice(start, start + batch),
      })
    }
    setSaving(false)
    if (ok) onOpenChange(false)
  }

  const editedMatch = editing === undefined ? undefined : byId.get(editing)
  const editedPlacement = proposal.placements.find((placement) => placement.matchId === editing)

  return (
    <>
      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={open}
        onOpenChange={onOpenChange}
        size="wide"
        phone="full"
        title={intl.formatMessage({ id: 'schedule.auto.title' })}
        testId="auto-schedule-sheet"
        footer={
          <div className="flex flex-col gap-2">
            {outside ? (
              <p role="alert" className="text-sm text-danger">
                <FormattedMessage
                  id="championship.dates.dayOutside"
                  values={{ start: period.start, end: period.end }}
                />
              </p>
            ) : null}
            <Button
              fullWidth
              pending={saving}
              disabled={proposal.placements.length === 0 || outside}
              data-testid="auto-apply"
              onClick={() => {
                void apply()
              }}
            >
              <FormattedMessage
                id="schedule.auto.apply"
                values={{ count: proposal.placements.length }}
              />
            </Button>
          </div>
        }
      >
        <div className="@container">
          <div className="grid grid-cols-1 gap-6 @3xl:grid-cols-5">
            {/*
              The proposal, by day: each game can be moved or left out. It comes
              first, so what "Agendar" applies (the dates, times and courts) is
              read (and met by a keyboard) before the button in the footer, never
              below the fold of the inputs; the inputs that make it follow.
            */}
            <section
              aria-live="polite"
              className="flex min-w-0 flex-col gap-3 @3xl:col-span-3"
              data-testid="auto-proposal"
            >
              <h3 className="font-semibold">
                <FormattedMessage
                  id="schedule.auto.preview"
                  values={{ placed: proposal.placements.length, total: games.length }}
                />
              </h3>
              {[...days].map(([day, placements]) => (
                <div key={day} className="flex flex-col gap-1">
                  <h4 className="text-sm font-semibold text-text-muted first-letter:uppercase">
                    {format.day(`${day}T12:00:00`)}
                  </h4>
                  <ol
                    className="flex flex-col divide-y divide-border rounded-2xl border border-border"
                    data-testid="auto-preview"
                  >
                    {placements.map((placement) => {
                      const match = byId.get(placement.matchId)
                      if (match === undefined) return null
                      const clash = proposal.clashes.get(match.id)?.[0]
                      const moved = overrides.get(match.id)?.kind === 'moved'
                      return (
                        <li
                          key={placement.matchId}
                          className="flex min-h-12 items-center gap-2 py-1 pr-1 pl-3 text-sm"
                        >
                          <span className="w-12 shrink-0 font-semibold tabular-nums">
                            {format.time(placement.scheduledAt)}
                          </span>
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="flex min-w-0 items-center gap-1.5">
                              <TeamMark team={teams.get(match.homeTeamId)} />
                              <TeamMark team={teams.get(match.awayTeamId)} />
                              <span className="truncate">{gameName(match)}</span>
                            </span>
                            <span className="truncate text-xs text-text-muted">
                              {[
                                match.context.kind === 'competition'
                                  ? intl.formatMessage(
                                      { id: 'competition.round' },
                                      { round: match.context.round },
                                    )
                                  : undefined,
                                courtName(placement.courtId),
                                moved
                                  ? intl.formatMessage({ id: 'schedule.auto.moved' })
                                  : undefined,
                              ]
                                .filter(Boolean)
                                .join(dot)}
                            </span>
                            {clash === undefined ? null : (
                              <span className="flex items-center gap-1 text-xs text-warning">
                                <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0" />
                                <ClashText clash={clash} competition={competition} />
                              </span>
                            )}
                          </span>
                          <IconButton
                            label={intl.formatMessage(
                              { id: 'schedule.auto.adjust' },
                              { game: gameName(match) },
                            )}
                            data-testid="auto-adjust"
                            onClick={() => {
                              setEditing(match.id)
                            }}
                          >
                            <CalendarClock aria-hidden="true" />
                          </IconButton>
                        </li>
                      )
                    })}
                  </ol>
                </div>
              ))}
              <LeftGames left={proposal.left} end={period.end} />
              {dropped.length > 0 ? (
                <div className="flex flex-col gap-1">
                  <h4 className="text-sm font-semibold text-text-muted">
                    <FormattedMessage id="schedule.auto.dropped" />
                  </h4>
                  <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border">
                    {dropped.map((match) => (
                      <li
                        key={match.id}
                        className="flex min-h-12 items-center gap-2 py-1 pr-1 pl-3 text-sm"
                      >
                        <span className="flex min-w-0 flex-1 items-center gap-1.5">
                          <TeamMark team={teams.get(match.homeTeamId)} />
                          <TeamMark team={teams.get(match.awayTeamId)} />
                          <span className="truncate">{gameName(match)}</span>
                        </span>
                        <IconButton
                          label={intl.formatMessage(
                            { id: 'schedule.auto.restore' },
                            { game: gameName(match) },
                          )}
                          onClick={() => {
                            override(match.id, undefined)
                          }}
                        >
                          <RotateCcw aria-hidden="true" />
                        </IconButton>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>

            {/* What the proposal is made from. */}
            <section
              className="flex min-w-0 flex-col gap-4 @3xl:col-span-2"
              data-testid="auto-inputs"
            >
              <div className="flex items-center gap-1">
                <h3 className="font-semibold">
                  <FormattedMessage id="schedule.auto.inputs" />
                </h3>
                <FieldHelp
                  label={intl.formatMessage({ id: 'schedule.auto.inputs' })}
                  help={intl.formatMessage(
                    { id: 'schedule.auto.description' },
                    { start: period.start, end: period.end },
                  )}
                />
              </div>
              {rounds.length > 1 ? (
                <Combobox
                  label={intl.formatMessage({ id: 'schedule.auto.which' })}
                  required
                  value={round}
                  onValueChange={setRound}
                  options={[
                    {
                      value: 'all',
                      label: intl.formatMessage(
                        { id: 'schedule.auto.allWaiting' },
                        { count: waiting.length },
                      ),
                    },
                    ...rounds.map((value) => ({
                      value: String(value),
                      label: intl.formatMessage({ id: 'competition.round' }, { round: value }),
                    })),
                  ]}
                />
              ) : null}

              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-sm font-semibold">
                  <FormattedMessage id="schedule.auto.times" />
                </legend>
                <ul className="flex flex-col gap-3">
                  {times.map((time) => (
                    <li
                      key={time.id}
                      className="flex flex-col gap-2 rounded-xl border border-border p-3"
                      data-testid="auto-time"
                    >
                      <div
                        role="group"
                        aria-label={intl.formatMessage({ id: 'schedule.auto.weekday' })}
                        className="flex flex-wrap gap-1.5"
                      >
                        {weekdays.map((weekday) => (
                          <Chip
                            key={weekday}
                            active={time.weekday === weekday}
                            className="min-w-11 px-2"
                            onClick={() => {
                              setTime({ ...time, weekday })
                            }}
                          >
                            <span aria-hidden="true">
                              <FormattedMessage id={`weekday.short.${asWeekday(weekday)}`} />
                            </span>
                            <span className="sr-only">
                              <FormattedMessage id={`weekday.${asWeekday(weekday)}`} />
                            </span>
                          </Chip>
                        ))}
                      </div>
                      <div className="flex items-end gap-2">
                        <div className="min-w-0 flex-1">
                          <TextField
                            type="time"
                            label={intl.formatMessage({ id: 'schedule.auto.from' })}
                            required
                            value={time.from}
                            onChange={(event) => {
                              const parsed = ClockTime.safeParse(event.target.value)
                              if (parsed.success) setTime({ ...time, from: parsed.data })
                            }}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <TextField
                            type="time"
                            label={intl.formatMessage({ id: 'schedule.auto.to' })}
                            required
                            value={time.to}
                            onChange={(event) => {
                              const parsed = ClockTime.safeParse(event.target.value)
                              if (parsed.success) setTime({ ...time, to: parsed.data })
                            }}
                          />
                        </div>
                        {times.length > 1 ? (
                          <IconButton
                            label={intl.formatMessage({ id: 'schedule.auto.time.remove' })}
                            onClick={() => {
                              setTimes(times.filter((row) => row.id !== time.id))
                            }}
                          >
                            <Trash2 aria-hidden="true" />
                          </IconButton>
                        ) : null}
                      </div>
                      {time.from < time.to ? null : (
                        <p role="alert" className="text-sm text-danger">
                          <FormattedMessage id="schedule.auto.time.error" />
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
                <Button
                  size="sm"
                  variant="ghost"
                  className="self-start"
                  data-testid="auto-time-add"
                  onClick={() => {
                    const last = times.at(-1) ?? { id: 0, weekday: 6, from: '09:00', to: '13:00' }
                    const id = Math.max(0, ...times.map((row) => row.id)) + 1
                    setTimes([...times, { ...last, id, weekday: (last.weekday + 1) % 7 }])
                  }}
                >
                  <Plus aria-hidden="true" className="size-4" />
                  <FormattedMessage id="schedule.auto.time.add" />
                </Button>
              </fieldset>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2 min-w-0">
                  <TextField
                    type="date"
                    label={intl.formatMessage({ id: 'schedule.auto.fromDay' })}
                    help={intl.formatMessage({ id: 'schedule.auto.until' }, { end: period.end })}
                    required
                    value={from}
                    min={allowed.min}
                    max={allowed.max}
                    {...(fromValid
                      ? {}
                      : {
                          error: intl.formatMessage(
                            { id: 'championship.dates.dayOutside' },
                            { start: period.start, end: period.end },
                          ),
                        })}
                    data-testid="auto-from"
                    onChange={(event) => {
                      setFrom(event.target.value)
                    }}
                  />
                </div>
                <TextField
                  type="time"
                  label={intl.formatMessage({ id: 'championship.dates.time' })}
                  required
                  value={fromTime}
                  step={300}
                  data-testid="auto-from-time"
                  onChange={(event) => {
                    setFromTime(event.target.value)
                  }}
                />
              </div>
              <Stepper
                label={intl.formatMessage({ id: 'schedule.auto.minutes' })}
                help={intl.formatMessage({ id: 'schedule.auto.minutes.help' })}
                required
                decreaseLabel={intl.formatMessage({ id: 'championship.new.minutes.less' })}
                increaseLabel={intl.formatMessage({ id: 'championship.new.minutes.more' })}
                min={5}
                max={180}
                step={5}
                value={minutes}
                testId="auto-minutes"
                onValueChange={setMinutes}
              />
              <Stepper
                label={intl.formatMessage({ id: 'schedule.auto.perDay' })}
                required
                decreaseLabel={intl.formatMessage({ id: 'rules.less' })}
                increaseLabel={intl.formatMessage({ id: 'rules.more' })}
                min={1}
                max={6}
                value={perDay}
                testId="auto-per-day"
                onValueChange={setPerDay}
              />
              {courts.length > 1 ? (
                <div className="flex flex-col gap-2">
                  <span className="text-sm font-semibold">
                    <FormattedMessage id="schedule.auto.courts" />
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {courts.map((court) => (
                      <Chip
                        key={court.id}
                        active={chosen.has(court.id)}
                        onClick={() => {
                          const next = new Set(chosen)
                          if (next.has(court.id)) {
                            /* At least one court stays on. */
                            if (next.size > 1) next.delete(court.id)
                          } else next.add(court.id)
                          setChosen(next)
                        }}
                      >
                        {court.name}
                      </Chip>
                    ))}
                  </div>
                </div>
              ) : null}
            </section>
          </div>
        </div>
      </Sheet>
      <AdjustSheet
        open={editedMatch !== undefined && editedPlacement !== undefined}
        onOpenChange={(next) => {
          if (!next) setEditing(undefined)
        }}
        title={editedMatch === undefined ? '' : gameName(editedMatch)}
        placement={editedPlacement}
        courts={courts}
        competition={competition}
        onMove={(placement) => {
          override(placement.matchId, { kind: 'moved', placement })
          setEditing(undefined)
        }}
        onDrop={(matchId) => {
          override(matchId, { kind: 'dropped' })
          setEditing(undefined)
        }}
      />
    </>
  )
}

/** Drawn only while open or closing. */
function AdjustSheet(props: ComponentProps<typeof AdjustSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      {props.placement === undefined ? null : (
        <AdjustSheetContent key={props.placement.matchId} {...props} />
      )}
    </WhileOpen>
  )
}

/** One game of the proposal: another day, time or court, or left out of it. */
function AdjustSheetContent({
  open,
  onOpenChange,
  title,
  placement,
  courts,
  competition,
  onMove,
  onDrop,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  placement: Placement | undefined
  courts: readonly Court[]
  competition: Competition
  onMove: (placement: Placement) => void
  onDrop: (matchId: MatchId) => void
}) {
  const intl = useIntl()
  const start = placement === undefined ? new Date() : new Date(placement.scheduledAt)
  const [day, setDay] = useState(() => localDay(start))
  const [time, setTime] = useState(() => localTime(start))
  const [courtId, setCourtId] = useState<string>(placement?.courtId ?? '')
  const allowed = allowedGameDays(competition)
  const period = useDatesText(competition)
  const at = fromLocal(day, time)
  /* The kick-off on the championship's clock; while the time is half typed, the day alone. */
  const inside =
    at === undefined
      ? gameDayProblem(competition, day) === undefined
      : gameDateProblem(competition, at) === undefined

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      testId="auto-adjust-sheet"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <Button
            variant="ghost"
            data-testid="auto-drop"
            onClick={() => {
              if (placement !== undefined) onDrop(placement.matchId)
            }}
          >
            <Trash2 aria-hidden="true" className="size-4" />
            <FormattedMessage id="schedule.auto.drop" />
          </Button>
          <Button
            disabled={at === undefined || !inside}
            data-testid="auto-move"
            onClick={() => {
              if (placement === undefined || at === undefined) return
              const court = courts.find((row) => row.id === courtId)
              onMove({ matchId: placement.matchId, scheduledAt: at, courtId: court?.id ?? null })
            }}
          >
            <FormattedMessage id="schedule.auto.move" />
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField
            type="date"
            label={intl.formatMessage({ id: 'game.day' })}
            required
            value={day}
            min={allowed.min}
            max={allowed.max}
            {...(inside
              ? {}
              : {
                  error: intl.formatMessage(
                    { id: 'championship.dates.dayOutside' },
                    { start: period.start, end: period.end },
                  ),
                })}
            onChange={(event) => {
              setDay(event.target.value)
            }}
          />
          <TextField
            type="time"
            label={intl.formatMessage({ id: 'game.time' })}
            required
            value={time}
            step={300}
            onChange={(event) => {
              setTime(event.target.value)
            }}
          />
        </div>
        {courts.length > 0 ? (
          <Combobox
            label={intl.formatMessage({ id: 'game.court' })}
            value={courtId}
            options={[
              { value: '', label: intl.formatMessage({ id: 'game.court.none' }) },
              ...courts.map((court) => ({ value: court.id, label: court.name })),
            ]}
            onValueChange={setCourtId}
          />
        ) : null}
      </div>
    </Sheet>
  )
}

const leftMessage = {
  noTime: 'schedule.left.noTime',
  order: 'schedule.left.order',
  full: 'schedule.left.full',
  teams: 'schedule.left.teams',
} as const satisfies Record<LeftReason, string>

/** The games the proposal could not place, by why: they keep no date, and nothing was squeezed in. */
export function LeftGames({
  left,
  end,
}: {
  left: readonly { match: Match; reason: LeftReason }[]
  /** The end of the period, in words. */
  end: string
}) {
  if (left.length === 0) return null
  const reasons = (['noTime', 'order', 'full', 'teams'] as const).flatMap((reason) => {
    const count = left.filter((row) => row.reason === reason).length
    return count === 0 ? [] : [{ reason, count }]
  })
  return (
    <ul
      role="status"
      className="flex flex-col gap-1 rounded-xl border border-warning p-3 text-sm"
      data-testid="auto-left"
    >
      {reasons.map(({ reason, count }) => (
        <li key={reason} className="flex items-start gap-2">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
          <span>
            <FormattedMessage id={leftMessage[reason]} values={{ count, end }} />
          </span>
        </li>
      ))}
    </ul>
  )
}
