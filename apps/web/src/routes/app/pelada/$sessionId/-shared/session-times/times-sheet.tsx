import { sessionTimesOf, sessionTimesProblem, type Instant, type Session } from '@repo/domain'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import { Sheet, SheetFooter } from '@/components/ui/sheet'
import { setSessionTimes } from '@/lib/data'
import { fromLocal, localDay, localTime } from '@/lib/local-time'

/** A moment as its two inputs; both empty is not known. */
type Moment = { day: string; time: string }

type Draft = { startsAt: Moment; endsAt: Moment; startedAt: Moment; endedAt: Moment }

type Field = keyof Draft

function momentOf(instant: string | null): Moment {
  if (instant === null) return { day: '', time: '' }
  const date = new Date(instant)
  return { day: localDay(date), time: localTime(date) }
}

/**
 * A moment read back: `null` when both are empty, `undefined` while only one
 * is filled. An end given as a time alone is on the day it started, as most
 * peladas end the day they start.
 */
function read(moment: Moment, startDay: string): Instant | null | undefined {
  if (moment.day === '' && moment.time === '') return null
  if (moment.time === '') return undefined
  return fromLocal(moment.day === '' ? startDay : moment.day, moment.time)
}

/**
 * When the day is meant to be and when it really was, as image-5 of the
 * wave 6 references: the plan moves only before the day, what really
 * happened only once it started (and its end once it is over), so what
 * cannot change is shown but not editable. A form that submits: the four
 * hold together (an end after its start), so they are checked and saved as
 * one, and undone as one.
 */
export function TimesSheet({
  open,
  onOpenChange,
  session,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  session: Session
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'session.times.title' })}
    >
      {open ? (
        <TimesForm
          session={session}
          onDone={() => {
            onOpenChange(false)
          }}
        />
      ) : null}
    </Sheet>
  )
}

function TimesForm({ session, onDone }: { session: Session; onDone: () => void }) {
  const intl = useIntl()
  const formId = useId()
  const stored = sessionTimesOf(session)
  const [draft, setDraft] = useState<Draft>(() => ({
    startsAt: momentOf(stored.startsAt),
    endsAt: momentOf(stored.endsAt),
    startedAt: momentOf(stored.startedAt),
    endedAt: momentOf(stored.endedAt),
  }))
  const [shown, setShown] = useState(false)
  const [saving, setSaving] = useState(false)

  const planEditable = session.status === 'scheduled'
  const startEditable = session.status === 'live' || session.status === 'finished'
  const endEditable = session.status === 'finished'

  const startsAt = read(draft.startsAt, draft.startsAt.day)
  const endsAt = read(draft.endsAt, draft.startsAt.day)
  const startedAt = read(draft.startedAt, draft.startsAt.day)
  const endedAt = read(
    draft.endedAt,
    draft.startedAt.day === '' ? draft.startsAt.day : draft.startedAt.day,
  )
  const incomplete =
    startsAt === undefined ||
    startsAt === null ||
    endsAt === undefined ||
    startedAt === undefined ||
    endedAt === undefined
  const times = incomplete ? undefined : { startsAt, endsAt, startedAt, endedAt }
  const problem = times === undefined ? 'incomplete' : sessionTimesProblem(times)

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
            label={intl.formatMessage({ id: 'session.times.day' })}
            type="date"
            value={value.day}
            required={field === 'startsAt'}
            data-testid={`times-${field}-day`}
            onChange={(event) => {
              change(field, { day: event.target.value })
            }}
          />
          <TextField
            label={intl.formatMessage({ id: 'session.times.time' })}
            type="time"
            value={value.time}
            required={field === 'startsAt'}
            data-testid={`times-${field}-time`}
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
      onSubmit={(event) => {
        event.preventDefault()
        if (times === undefined || problem !== undefined) {
          setShown(true)
          return
        }
        setSaving(true)
        void setSessionTimes({ sessionId: session.id, times }).then((saved) => {
          setSaving(false)
          if (saved) onDone()
        })
      }}
      aria-busy={saving}
    >
      <SheetFooter>
        <Button type="submit" form={formId} fullWidth pending={saving} data-testid="times-submit">
          <FormattedMessage id="session.times.save" />
        </Button>
      </SheetFooter>
      <section className="flex flex-col gap-4">
        <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="session.times.planned" />
        </h3>
        {planEditable ? null : (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="session.times.planned.locked" />
          </p>
        )}
        {moment('startsAt', intl.formatMessage({ id: 'session.times.start' }), planEditable)}
        {moment('endsAt', intl.formatMessage({ id: 'session.times.end' }), planEditable)}
      </section>

      <section className="flex flex-col gap-4 border-t border-border pt-6">
        <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="session.times.played" />
        </h3>
        <p className="text-sm text-text-muted">
          <FormattedMessage
            id={startEditable ? 'session.times.played.hint' : 'session.times.played.ahead'}
          />
        </p>
        {moment('startedAt', intl.formatMessage({ id: 'session.times.start' }), startEditable)}
        {moment('endedAt', intl.formatMessage({ id: 'session.times.end' }), endEditable)}
        {startEditable && !endEditable ? (
          <p className="-mt-2 text-xs text-text-muted">
            <FormattedMessage id="session.times.error.endWhileLive" />
          </p>
        ) : null}
      </section>

      {shown && problem !== undefined ? (
        <p role="alert" className="text-sm text-danger" data-testid="times-error">
          <FormattedMessage id={`session.times.error.${problem}`} />
        </p>
      ) : null}
    </form>
  )
}
