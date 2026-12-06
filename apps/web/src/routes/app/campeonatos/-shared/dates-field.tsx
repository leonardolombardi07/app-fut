import { CompetitionDates, LocalDate, addDays } from '@repo/domain'
import { useId } from 'react'
import { useIntl } from 'react-intl'
import { FieldHelp, TextField } from '@/components/ui/field'
import { useFormat } from '@/lib/format'
import { localDay } from '@/lib/local-time'

/*
 * A championship's first and last day of play (C13.13), as two date inputs.
 * The same pair is filled in when a championship is made and changed live in
 * its rules; every game's date input is then limited to them.
 */

/** The two days as typed: a half-typed date is kept until it is whole. */
export type DatesDraft = { startsOn: string; endsOn: string }

/** From today to eight weeks on: a usual amateur championship. */
export function defaultDates(today: LocalDate): DatesDraft {
  return { startsOn: today, endsOn: addDays(today, 7 * 8) }
}

/** The dates, when both are whole, in order and at most two years apart. */
export function parsedDates(draft: DatesDraft): CompetitionDates | undefined {
  const parsed = CompetitionDates.safeParse(draft)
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
  /** Said under both fields: dates out of order, or games that would fall outside. */
  error?: string | undefined
  testId?: string
}) {
  const intl = useIntl()
  const format = useFormat()
  const labelId = useId()
  const label = intl.formatMessage({ id: 'championship.dates' })
  const valid = parsedDates(value)
  const shownError =
    error ??
    (value.startsOn !== '' && value.endsOn !== '' && valid === undefined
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
      {/* A phone's native date boxes do not fit side by side: they pair up once there is room. */}
      <div className="@container">
        <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2">
          <TextField
            type="date"
            label={intl.formatMessage({ id: 'championship.dates.start' })}
            required
            value={value.startsOn}
            data-testid={`${testId}-start`}
            {...hint(value.startsOn)}
            onChange={(event) => {
              onChange({ ...value, startsOn: event.target.value })
            }}
            onBlur={onCommit}
          />
          <TextField
            type="date"
            label={intl.formatMessage({ id: 'championship.dates.end' })}
            required
            value={value.endsOn}
            min={value.startsOn === '' ? undefined : value.startsOn}
            data-testid={`${testId}-end`}
            {...hint(value.endsOn)}
            onChange={(event) => {
              onChange({ ...value, endsOn: event.target.value })
            }}
            onBlur={onCommit}
          />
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
