import {
  ClockTime,
  CompetitionDates,
  LocalDate,
  addDays,
  dayEnd,
  dayStart,
  localClockOf,
  localDateTime,
  localDayOf,
} from '@repo/domain'
import { useId } from 'react'
import { useIntl } from 'react-intl'
import { FieldHelp, TextField } from '@/components/ui/field'
import { useFormat } from '@/lib/format'
import { localDay } from '@/lib/local-time'

/*
 * When a championship starts and ends (C13.13, with hours since C16.14): a
 * day and a time for each, on the clock of its venue. The time is optional:
 * left empty, the start is the beginning of its day and the end the last
 * minute of its day. The same fields are filled in when a championship is
 * made and changed afterwards (its header, its rules); every game's date is
 * then limited to them.
 */

/** The four inputs as typed: a half-typed value is kept until it is whole. An empty time is the whole day. */
export type DatesDraft = { startDay: string; startTime: string; endDay: string; endTime: string }

/** From today to eight weeks on, whole days: a usual amateur championship. */
export function defaultDates(today: LocalDate): DatesDraft {
  return { startDay: today, startTime: '', endDay: addDays(today, 7 * 8), endTime: '' }
}

/** The dates as the inputs show them: a start at 00:00 and an end at 23:59 show no time. */
export function draftOf(dates: CompetitionDates): DatesDraft {
  const start = localClockOf(dates.startsAt)
  const end = localClockOf(dates.endsAt)
  return {
    startDay: localDayOf(dates.startsAt),
    startTime: start === dayStart ? '' : start,
    endDay: localDayOf(dates.endsAt),
    endTime: end === dayEnd ? '' : end,
  }
}

/** The dates, when the days are whole, the end is after the start and at most two years on. */
export function parsedDates(draft: DatesDraft): CompetitionDates | undefined {
  const startDay = LocalDate.safeParse(draft.startDay)
  const endDay = LocalDate.safeParse(draft.endDay)
  const startTime = ClockTime.safeParse(draft.startTime === '' ? dayStart : draft.startTime)
  const endTime = ClockTime.safeParse(draft.endTime === '' ? dayEnd : draft.endTime)
  if (!startDay.success || !endDay.success || !startTime.success || !endTime.success) {
    return undefined
  }
  const parsed = CompetitionDates.safeParse({
    startsAt: localDateTime(startDay.data, startTime.data),
    endsAt: localDateTime(endDay.data, endTime.data),
  })
  return parsed.success ? parsed.data : undefined
}

/** Today as a calendar day, where the viewer is. */
export function todayOf(at: string): LocalDate {
  return LocalDate.parse(localDay(new Date(at)))
}

export function DatesField({
  value,
  onChange,
  onCommit,
  error,
  testId = 'championship-dates',
}: {
  value: DatesDraft
  onChange: (next: DatesDraft) => void
  /** Called when a field is left: a live edit sends from here. */
  onCommit?: () => void
  /** Said under the fields: an end before the start, or games that would fall outside. */
  error?: string | undefined
  testId?: string
}) {
  const intl = useIntl()
  const format = useFormat()
  const labelId = useId()
  const label = intl.formatMessage({ id: 'championship.dates' })
  const time = intl.formatMessage({ id: 'championship.dates.time' })
  const valid = parsedDates(value)
  const shownError =
    error ??
    (value.startDay !== '' && value.endDay !== '' && valid === undefined
      ? intl.formatMessage({ id: 'championship.dates.error' })
      : undefined)

  function hint(day: string): { hint?: string } {
    return LocalDate.safeParse(day).success ? { hint: format.day(`${day}T12:00:00`) } : {}
  }

  return (
    <div
      className="flex flex-col gap-2"
      role="group"
      aria-labelledby={labelId}
      data-testid={testId}
    >
      <div className="flex items-center gap-1">
        <span id={labelId} className="text-sm font-semibold">
          {label}
        </span>
        <FieldHelp label={label} help={intl.formatMessage({ id: 'championship.dates.help' })} />
      </div>
      {/* The day takes two thirds and its time the rest; the two ends pair up once there is room. */}
      <div className="@container">
        <div className="grid grid-cols-1 gap-3 @2xl:grid-cols-2">
          <div
            role="group"
            aria-label={intl.formatMessage({ id: 'championship.dates.start.group' })}
            className="grid grid-cols-3 gap-3"
          >
            <div className="col-span-2 min-w-0">
              <TextField
                type="date"
                label={intl.formatMessage({ id: 'championship.dates.start' })}
                required
                value={value.startDay}
                data-testid={`${testId}-start`}
                {...hint(value.startDay)}
                onChange={(event) => {
                  onChange({ ...value, startDay: event.target.value })
                }}
                onBlur={onCommit}
              />
            </div>
            <TextField
              type="time"
              label={time}
              value={value.startTime}
              step={300}
              data-testid={`${testId}-start-time`}
              onChange={(event) => {
                onChange({ ...value, startTime: event.target.value })
              }}
              onBlur={onCommit}
            />
          </div>
          <div
            role="group"
            aria-label={intl.formatMessage({ id: 'championship.dates.end.group' })}
            className="grid grid-cols-3 gap-3"
          >
            <div className="col-span-2 min-w-0">
              <TextField
                type="date"
                label={intl.formatMessage({ id: 'championship.dates.end' })}
                required
                value={value.endDay}
                min={value.startDay === '' ? undefined : value.startDay}
                data-testid={`${testId}-end`}
                {...hint(value.endDay)}
                onChange={(event) => {
                  onChange({ ...value, endDay: event.target.value })
                }}
                onBlur={onCommit}
              />
            </div>
            <TextField
              type="time"
              label={time}
              value={value.endTime}
              step={300}
              data-testid={`${testId}-end-time`}
              onChange={(event) => {
                onChange({ ...value, endTime: event.target.value })
              }}
              onBlur={onCommit}
            />
          </div>
        </div>
      </div>
      {shownError === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {shownError}
        </p>
      )}
    </div>
  )
}
