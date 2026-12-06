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
import { fromLocal, localDay, localTime } from '@/lib/local-time'

/** A moment as its two inputs; both empty is not known. */
type Moment = { day: string; time: string }

/** The four times as the settings' form holds them until it is saved. */
export type TimesDraft = { startsAt: Moment; endsAt: Moment; startedAt: Moment; endedAt: Moment }

type Field = keyof TimesDraft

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

export function timesDraftOf(session: Session): TimesDraft {
  const times = sessionTimesOf(session)
  return {
    startsAt: momentOf(times.startsAt),
    endsAt: momentOf(times.endsAt),
    startedAt: momentOf(times.startedAt),
    endedAt: momentOf(times.endedAt),
  }
}

/**
 * The four times the form says, or `undefined` while one is half typed. A
 * time the form shows unchanged keeps the stored value as it was written:
 * the inputs hold minutes, and a stored time may carry seconds or another
 * offset, which would read as a move of the plan of a day already played.
 */
export function readTimes(value: TimesDraft, session: Session): SessionTimes | undefined {
  const stored = sessionTimesOf(session)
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
  const shown = timesDraftOf(session)
  function kept<Value extends Instant | null>(field: Field, next: Value, was: Value): Value {
    const unchanged =
      value[field].day === shown[field].day && value[field].time === shown[field].time
    return unchanged ? was : next
  }
  return {
    startsAt: kept('startsAt', startsAt, stored.startsAt),
    endsAt: kept('endsAt', endsAt, stored.endsAt),
    startedAt: kept('startedAt', startedAt, stored.startedAt),
    endedAt: kept('endedAt', endedAt, stored.endedAt),
  }
}

export function sameTimes(a: SessionTimes, b: SessionTimes): boolean {
  return (
    same(a.startsAt, b.startsAt) &&
    same(a.endsAt, b.endsAt) &&
    same(a.startedAt, b.startedAt) &&
    same(a.endedAt, b.endedAt)
  )
}

/** What keeps the form's times from being saved, if anything. */
export function timesProblemOf(
  value: TimesDraft,
  session: Session,
): ReturnType<typeof sessionTimesProblem> | 'incomplete' {
  const times = readTimes(value, session)
  return times === undefined ? 'incomplete' : sessionTimesProblem(times)
}

/**
 * When the day is meant to be and when it really was, as image-5 of the
 * wave 6 references: the plan moves only before the day, what really
 * happened only once it started (and its end once it is over), so what
 * cannot change is shown but not editable. A part of the settings' form,
 * saved with the rest (C10.4.3); the four go as one command. What does not
 * hold yet is said under the dates once a field is left.
 */
export function TimesForm({
  session,
  value,
  onChange,
}: {
  session: Session
  value: TimesDraft
  onChange: (next: TimesDraft) => void
}) {
  const intl = useIntl()
  const [left, setLeft] = useState(false)
  const problem = timesProblemOf(value, session)

  const planEditable = session.status === 'scheduled'
  const startEditable = session.status === 'live' || session.status === 'finished'
  const endEditable = session.status === 'finished'

  function change(field: Field, next: Partial<Moment>): void {
    onChange({ ...value, [field]: { ...value[field], ...next } })
  }

  function moment(field: Field, label: string, editable: boolean) {
    const typed = value[field]
    return (
      <fieldset className="flex flex-col gap-2" disabled={!editable}>
        <legend className="mb-2 text-sm font-semibold">{label}</legend>
        {/* A phone's native date and time boxes do not fit side by side: they pair up once there is room. */}
        <div className="@container">
          <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2">
            <TextField
              label={intl.formatMessage({ id: 'session.times.day' })}
              type="date"
              value={typed.day}
              required={field === 'startsAt'}
              data-testid={`times-${field}-day`}
              onChange={(event) => {
                change(field, { day: event.target.value })
              }}
            />
            <TextField
              label={intl.formatMessage({ id: 'session.times.time' })}
              type="time"
              value={typed.time}
              required={field === 'startsAt'}
              data-testid={`times-${field}-time`}
              onChange={(event) => {
                change(field, { time: event.target.value })
              }}
            />
          </div>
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
      {left && problem !== undefined ? (
        <p role="alert" className="text-sm text-danger" data-testid="times-error">
          <FormattedMessage id={`session.times.error.${problem}`} />
        </p>
      ) : null}
    </div>
  )
}
