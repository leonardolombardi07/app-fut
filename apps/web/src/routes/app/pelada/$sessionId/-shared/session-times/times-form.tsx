import { sessionEndOf, sessionTimingOf, type Session, type SessionTiming } from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { TextField } from '@/components/ui/field'
import { useFormat } from '@/lib/format'
import { fromLocal, localDay, localTime } from '@/lib/local-time'
import { DurationField } from '../../../../-shared/duration-field'

/**
 * A day is a start and a duration, never a start and an end (architecture.md
 * 18, "When a day is played"): one pair, the organizers' word, set before or
 * after it is played.
 */
export type TimesDraft = { day: string; time: string; durationMinutes: number | null }

export function timesDraftOf(session: Session): TimesDraft {
  const date = new Date(session.startsAt)
  return {
    day: localDay(date),
    time: localTime(date),
    durationMinutes: session.durationMinutes ?? null,
  }
}

/**
 * The pair the form says, or `undefined` while the start is half typed. A
 * start the form shows unchanged keeps the stored value as it was written:
 * the inputs hold minutes, and a stored start may carry seconds or another
 * offset, which would read as a move.
 */
export function readTimes(value: TimesDraft, session: Session): SessionTiming | undefined {
  const startsAt = fromLocal(value.day, value.time)
  if (startsAt === undefined) return undefined
  const shown = timesDraftOf(session)
  const unchanged = value.day === shown.day && value.time === shown.time
  return {
    startsAt: unchanged ? session.startsAt : startsAt,
    durationMinutes: value.durationMinutes,
  }
}

export function sameTimes(a: SessionTiming, b: SessionTiming): boolean {
  return Date.parse(a.startsAt) === Date.parse(b.startsAt) && a.durationMinutes === b.durationMinutes
}

/** Whether the form holds something it cannot send. */
export function timesProblemOf(value: TimesDraft, session: Session): 'incomplete' | undefined {
  return readTimes(value, session) === undefined ? 'incomplete' : undefined
}

/** Whether the form says something other than the stored pair. */
export function timesChanged(value: TimesDraft, session: Session): boolean {
  const read = readTimes(value, session)
  return read === undefined || !sameTimes(read, sessionTimingOf(session))
}

export function TimesForm({
  value,
  onChange,
}: {
  value: TimesDraft
  onChange: (next: TimesDraft) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const [left, setLeft] = useState(false)
  const startsAt = fromLocal(value.day, value.time)
  const end =
    startsAt === undefined || value.durationMinutes === null
      ? undefined
      : sessionEndOf({ startsAt, durationMinutes: value.durationMinutes })

  return (
    <div
      className="flex flex-col gap-6"
      data-testid="session-times-form"
      onBlur={() => {
        setLeft(true)
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold">
          <FormattedMessage id="session.times.start" />
        </legend>
        {/* A phone's native date and time boxes do not fit side by side: they pair up once there is room. */}
        <div className="@container">
          <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2">
            <TextField
              label={intl.formatMessage({ id: 'session.times.day' })}
              type="date"
              value={value.day}
              required
              data-testid="times-start-day"
              onChange={(event) => {
                onChange({ ...value, day: event.target.value })
              }}
            />
            <TextField
              label={intl.formatMessage({ id: 'session.times.time' })}
              type="time"
              value={value.time}
              required
              data-testid="times-start-time"
              onChange={(event) => {
                onChange({ ...value, time: event.target.value })
              }}
            />
          </div>
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <DurationField
          label={intl.formatMessage({ id: 'session.times.duration' })}
          minutes={value.durationMinutes ?? undefined}
          placeholder={intl.formatMessage({ id: 'session.times.duration.unsaid' })}
          testId="times-duration"
          onChange={(durationMinutes) => {
            onChange({ ...value, durationMinutes })
          }}
        />
        {/* Read, never typed: the end follows from the pair. */}
        {end === undefined ? null : (
          <p className="text-sm text-text-muted" data-testid="times-ends">
            <FormattedMessage
              id="session.times.ends"
              values={{ date: format.date(end), time: format.time(end) }}
            />
          </p>
        )}
      </div>

      {/* Said once the field is left, not at each keystroke of a date half typed. */}
      {left && startsAt === undefined ? (
        <p role="alert" className="text-sm text-danger" data-testid="times-error">
          <FormattedMessage id="session.times.error.incomplete" />
        </p>
      ) : null}
    </div>
  )
}
