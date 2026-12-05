import {
  sessionTimesOf,
  sessionTimesProblem,
  type Instant,
  type Session,
  type SessionTimes,
} from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { TextField } from '@/components/ui/field'
import { setSessionTimes } from '@/lib/data'
import { fromLocal, localDay, localTime } from '@/lib/local-time'
import { useSettled } from '../../../../-shared/use-settled'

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

/** The same moment: two instants written differently are one time. */
function same(a: Instant | null, b: Instant | null): boolean {
  return a === null || b === null ? a === b : Date.parse(a) === Date.parse(b)
}

function unchanged(a: SessionTimes, b: SessionTimes): boolean {
  return (
    same(a.startsAt, b.startsAt) &&
    same(a.endsAt, b.endsAt) &&
    same(a.startedAt, b.startedAt) &&
    same(a.endedAt, b.endedAt)
  )
}

function draftOf(times: SessionTimes): Draft {
  return {
    startsAt: momentOf(times.startsAt),
    endsAt: momentOf(times.endsAt),
    startedAt: momentOf(times.startedAt),
    endedAt: momentOf(times.endedAt),
  }
}

/**
 * When the day is meant to be and when it really was, as image-5 of the
 * wave 6 references: the plan moves only before the day, what really
 * happened only once it started (and its end once it is over), so what
 * cannot change is shown but not editable. Live like the rest of the
 * settings (architecture.md section 19): the four are saved together as soon
 * as they hold together (an end after its start) and the hand rests, one
 * step of undo each time. What does not hold yet stays here, said under the
 * dates once the field is left, and is never sent.
 */
export function TimesForm({ session }: { session: Session }) {
  const intl = useIntl()
  const stored = sessionTimesOf(session)
  /* What is being typed; `undefined` shows what is stored, as an undo or someone else left it. */
  const [draft, setDraft] = useState<Draft>()
  const [left, setLeft] = useState(false)
  const shownDraft = draft ?? draftOf(stored)
  const settle = useSettled((next: { times: SessionTimes; from: Draft }) => {
    void setSessionTimes({ sessionId: session.id, times: next.times }).then(() => {
      /* Unless it moved on while this was on its way. */
      setDraft((current) => (current === next.from ? undefined : current))
    })
  })

  const planEditable = session.status === 'scheduled'
  const startEditable = session.status === 'live' || session.status === 'finished'
  const endEditable = session.status === 'finished'

  function timesOf(value: Draft): SessionTimes | undefined {
    const startsAt = read(value.startsAt, value.startsAt.day)
    const endsAt = read(value.endsAt, value.startsAt.day)
    const startedAt = read(value.startedAt, value.startsAt.day)
    const endedAt = read(
      value.endedAt,
      value.startedAt.day === '' ? value.startsAt.day : value.startedAt.day,
    )
    if (
      startsAt === undefined ||
      startsAt === null ||
      endsAt === undefined ||
      startedAt === undefined ||
      endedAt === undefined
    ) {
      return undefined
    }
    return { startsAt, endsAt, startedAt, endedAt }
  }

  const times = timesOf(shownDraft)
  const problem = times === undefined ? 'incomplete' : sessionTimesProblem(times)

  function change(field: Field, next: Partial<Moment>): void {
    const from: Draft = { ...shownDraft, [field]: { ...shownDraft[field], ...next } }
    setDraft(from)
    const nextTimes = timesOf(from)
    if (nextTimes === undefined || sessionTimesProblem(nextTimes) !== undefined) return
    if (unchanged(nextTimes, stored)) return
    settle({ times: nextTimes, from })
  }

  function moment(field: Field, label: string, editable: boolean) {
    const value = shownDraft[field]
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
    <div
      className="flex flex-col gap-6"
      data-testid="session-times-form"
      onBlur={() => {
        setLeft(true)
      }}
    >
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

      {/* Said once the field is left, not at each keystroke of a date half typed. */}
      {left && draft !== undefined && problem !== undefined ? (
        <p role="alert" className="text-sm text-danger" data-testid="times-error">
          <FormattedMessage id={`session.times.error.${problem}`} />
        </p>
      ) : null}
    </div>
  )
}
