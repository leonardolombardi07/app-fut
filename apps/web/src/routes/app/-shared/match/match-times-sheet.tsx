import { matchTimesOf, matchTimesProblem, type Instant, type Match } from '@repo/domain'
import { ArrowLeftRight } from 'lucide-react'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp, TextField } from '@/components/ui/field'
import { Sheet, SheetFooter } from '@/components/ui/sheet'
import { TeamBadge } from '@/components/ui/team-badge'
import { setMatchTimes, swapMatchSides, teamPicture } from '@/lib/data'
import { fromLocal, localDay, localTime } from '@/lib/local-time'
import { sideName } from '@/lib/team-label'

/** A moment as its two inputs; both empty is not known. */
type Moment = { day: string; time: string }

type Draft = { scheduledAt: Moment; scheduledEndAt: Moment; startedAt: Moment; endedAt: Moment }

type Field = keyof Draft

function momentOf(instant: string | null): Moment {
  if (instant === null) return { day: '', time: '' }
  const date = new Date(instant)
  return { day: localDay(date), time: localTime(date) }
}

/**
 * A moment read back: `null` when both are empty, `undefined` while only the
 * day is filled. A time alone is on the day given as the fallback: a match
 * starts and ends on the day it is played.
 */
function read(moment: Moment, fallbackDay: string): Instant | null | undefined {
  if (moment.day === '' && moment.time === '') return null
  if (moment.time === '') return undefined
  const day = moment.day === '' ? fallbackDay : moment.day
  return day === '' ? undefined : fromLocal(day, moment.time)
}

/**
 * When a match was meant to be and when it really was (C8.6.6): nothing to
 * fill for the common pelada match, all four optional. The real start only
 * once it started, the real end once it finished; a championship game's
 * planned start is its plan's, moved from the game sheet. A form that
 * submits, as the session's times: the four hold together, as one command.
 * Nothing explains itself in always-visible lines (C16.17): what the sheet is
 * for sits behind the "?" of its title, and what each half takes behind the
 * "?" of its heading.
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
  /** The day the match belongs to, for a time typed without one: the pelada's, or the game's. */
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
  const formId = useId()
  const stored = matchTimesOf(match)
  const [draft, setDraft] = useState<Draft>(() => ({
    scheduledAt: momentOf(stored.scheduledAt),
    scheduledEndAt: momentOf(stored.scheduledEndAt),
    startedAt: momentOf(stored.startedAt),
    endedAt: momentOf(stored.endedAt),
  }))
  const [shown, setShown] = useState(false)
  const [saving, setSaving] = useState(false)

  const planStartEditable = match.context.kind === 'session'
  const startEditable = match.status === 'live' || match.status === 'finished'
  const endEditable = match.status === 'finished'

  const baseDay = day === undefined ? '' : localDay(new Date(day))
  const planDay = draft.scheduledAt.day === '' ? baseDay : draft.scheduledAt.day
  const playDay = draft.startedAt.day === '' ? planDay : draft.startedAt.day
  const scheduledAt = read(draft.scheduledAt, baseDay)
  const scheduledEndAt = read(draft.scheduledEndAt, planDay)
  const startedAt = read(draft.startedAt, planDay)
  const endedAt = read(draft.endedAt, playDay)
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
 * Home and away, ported from championships: in a pelada it only says which
 * side of the score a team reads on, so it sits here, out of the way, and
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
            <TeamBadge
              colours={sides[side].colours}
              picture={teamPicture(sides[side])}
              name={sideName(intl, sides[side])}
              size="sm"
            />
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
