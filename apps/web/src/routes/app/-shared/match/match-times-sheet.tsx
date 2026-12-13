import { matchTimesOf, matchTimesProblem, type Instant, type Match } from '@repo/domain'
import { ArrowLeftRight } from 'lucide-react'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp, TextField } from '@/components/ui/field'
import { Sheet, SheetFooter } from '@/components/ui/sheet'
import { setMatchTimes, swapMatchSides } from '@/lib/data'
import { fromWallClock, useClockZone, wallClockIn } from '@/lib/local-time'
import { sideName } from '@/lib/team-label'
import { TeamMark } from '@/lib/team-mark'

/** A moment as its two inputs; both empty is not known. */
type Moment = { day: string; time: string }

type Draft = { scheduledAt: Moment; scheduledEndAt: Moment; startedAt: Moment; endedAt: Moment }

type Field = keyof Draft

function momentOf(instant: string | null, timeZone: string): Moment {
  if (instant === null) return { day: '', time: '' }
  const { day, time } = wallClockIn(instant, timeZone)
  return { day, time }
}

/**
 * `null` when both are empty, `undefined` while only the day is filled. A
 * time alone is on the fallback day: a match starts and ends on the day it is
 * played.
 */
function read(moment: Moment, fallbackDay: string, timeZone: string): Instant | null | undefined {
  if (moment.day === '' && moment.time === '') return null
  if (moment.time === '') return undefined
  const day = moment.day === '' ? fallbackDay : moment.day
  return day === '' ? undefined : fromWallClock(day, moment.time, timeZone)
}

/**
 * A championship game's planned start is its plan's, not edited here. A form
 * that submits: the four hold together, as one command.
 */
export function MatchTimesSheet({
  open,
  onOpenChange,
  match,
  day,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  match: Match
  /** For a time typed without a day. */
  day: Instant | undefined
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'match.times.title' })}
      help={intl.formatMessage({ id: 'match.times.hint' })}
      testId="match-times-sheet"
    >
      {open ? (
        <TimesForm
          match={match}
          day={day}
          onDone={() => {
            onOpenChange(false)
          }}
        />
      ) : null}
    </Sheet>
  )
}

function TimesForm({
  match,
  day,
  onDone,
}: {
  match: Match
  day: Instant | undefined
  onDone: () => void
}) {
  const intl = useIntl()
  const timeZone = useClockZone()
  const formId = useId()
  const stored = matchTimesOf(match)
  const [draft, setDraft] = useState<Draft>(() => ({
    scheduledAt: momentOf(stored.scheduledAt, timeZone),
    scheduledEndAt: momentOf(stored.scheduledEndAt, timeZone),
    startedAt: momentOf(stored.startedAt, timeZone),
    endedAt: momentOf(stored.endedAt, timeZone),
  }))
  const [shown, setShown] = useState(false)
  const [saving, setSaving] = useState(false)

  const planStartEditable = match.context.kind === 'session'
  const startEditable = match.status === 'live' || match.status === 'finished'
  const endEditable = match.status === 'finished'

  const baseDay = day === undefined ? '' : wallClockIn(day, timeZone).day
  const planDay = draft.scheduledAt.day === '' ? baseDay : draft.scheduledAt.day
  const playDay = draft.startedAt.day === '' ? planDay : draft.startedAt.day
  /*
   * Not edited here, the plan goes back as stored: read from the minute fields, a date
   * taken from the start (`datedAtStart`, to the millisecond) would come back changed.
   */
  const scheduledAt = planStartEditable
    ? read(draft.scheduledAt, baseDay, timeZone)
    : stored.scheduledAt
  const scheduledEndAt = read(draft.scheduledEndAt, planDay, timeZone)
  const startedAt = read(draft.startedAt, planDay, timeZone)
  const endedAt = read(draft.endedAt, playDay, timeZone)
  const times =
    scheduledAt === undefined ||
    scheduledEndAt === undefined ||
    startedAt === undefined ||
    endedAt === undefined
      ? undefined
      : { scheduledAt, scheduledEndAt, startedAt, endedAt }
  const problem = times === undefined ? 'incomplete' : matchTimesProblem(times)

  function change(field: Field, next: Partial<Moment>): void {
    setDraft((current) => ({ ...current, [field]: { ...current[field], ...next } }))
  }

  function moment(field: Field, label: string, editable: boolean) {
    const value = draft[field]
    return (
      <fieldset className="flex flex-col gap-2" disabled={!editable}>
        <legend className="mb-2 text-sm font-semibold">{label}</legend>
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label={intl.formatMessage({ id: 'match.times.day' })}
            type="date"
            value={value.day}
            data-testid={`match-times-${field}-day`}
            onChange={(event) => {
              change(field, { day: event.target.value })
            }}
          />
          <TextField
            label={intl.formatMessage({ id: 'match.times.time' })}
            type="time"
            value={value.time}
            data-testid={`match-times-${field}-time`}
            onChange={(event) => {
              change(field, { time: event.target.value })
            }}
          />
        </div>
      </fieldset>
    )
  }

  return (
    <form
      id={formId}
      noValidate
      className="flex flex-col gap-6"
      aria-busy={saving}
      onSubmit={(event) => {
        event.preventDefault()
        if (times === undefined || problem !== undefined) {
          setShown(true)
          return
        }
        setSaving(true)
        void setMatchTimes({ matchId: match.id, times }).then((saved) => {
          setSaving(false)
          if (saved) onDone()
        })
      }}
    >
      <SheetFooter>
        <Button
          type="submit"
          form={formId}
          fullWidth
          pending={saving}
          data-testid="match-times-submit"
        >
          <FormattedMessage id="match.times.save" />
        </Button>
      </SheetFooter>
      <section className="flex flex-col gap-4">
        <div className="flex items-center gap-1">
          <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
            <FormattedMessage id="match.times.planned" />
          </h3>
          {planStartEditable ? null : (
            <FieldHelp
              label={intl.formatMessage({ id: 'match.times.planned' })}
              help={intl.formatMessage({ id: 'match.times.planned.plan' })}
            />
          )}
        </div>
        {moment('scheduledAt', intl.formatMessage({ id: 'match.times.start' }), planStartEditable)}
        {moment('scheduledEndAt', intl.formatMessage({ id: 'match.times.end' }), true)}
      </section>

      <section className="flex flex-col gap-4 border-t border-border pt-6">
        <div className="flex items-center gap-1">
          <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
            <FormattedMessage id="match.times.played" />
          </h3>
          <FieldHelp
            label={intl.formatMessage({ id: 'match.times.played' })}
            help={intl.formatMessage({
              id: startEditable
                ? endEditable
                  ? 'match.times.played.hint'
                  : 'match.times.played.live'
                : 'match.times.played.ahead',
            })}
          />
        </div>
        {moment('startedAt', intl.formatMessage({ id: 'match.times.start' }), startEditable)}
        {moment('endedAt', intl.formatMessage({ id: 'match.times.end' }), endEditable)}
      </section>

      {shown && problem !== undefined ? (
        <p role="alert" className="text-sm text-danger" data-testid="match-times-error">
          <FormattedMessage id={`match.times.error.${problem}`} />
        </p>
      ) : null}

      {match.context.kind === 'session' ? <Sides match={match} /> : null}
    </form>
  )
}

/**
 * In a pelada it only says which side of the score a team reads on, so it
 * swaps at once instead of waiting for the form: swapping again is the way back.
 */
function Sides({ match }: { match: Match }) {
  const [swapping, setSwapping] = useState(false)
  const intl = useIntl()
  const sides = match.context.sides
  if (sides === undefined) return null
  return (
    <section className="flex flex-col gap-3 border-t border-border pt-6" data-testid="match-sides">
      <div className="flex items-center gap-1">
        <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="match.sides.title" />
        </h3>
        <FieldHelp
          label={intl.formatMessage({ id: 'match.sides.title' })}
          help={intl.formatMessage({ id: 'match.sides.hint' })}
        />
      </div>
      <dl className="grid grid-cols-2 gap-3">
        {(['home', 'away'] as const).map((side) => (
          <div key={side} className="flex min-w-0 items-center gap-2">
            <TeamMark team={sides[side]} name={sideName(intl, sides[side])} size="sm" />
            <div className="min-w-0">
              <dt className="text-xs text-text-muted">
                <FormattedMessage id={`match.sides.${side}`} />
              </dt>
              <dd className="truncate font-semibold">{sideName(intl, sides[side])}</dd>
            </div>
          </div>
        ))}
      </dl>
      <Button
        type="button"
        variant="secondary"
        pending={swapping}
        data-testid="match-sides-swap"
        onClick={() => {
          setSwapping(true)
          void swapMatchSides({ matchId: match.id }).then(() => {
            setSwapping(false)
          })
        }}
      >
        <ArrowLeftRight aria-hidden="true" className="size-4" />
        <FormattedMessage id="match.sides.swap" />
      </Button>
    </section>
  )
}
