import {
  type BirthDate,
  type BirthDateParts,
  birthDateOf,
  birthDateParts,
  daysInMonth,
} from '@repo/domain'
import { useId } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Combobox } from '@/components/ui/combobox'
import { FieldHelp } from '@/components/ui/field'
import { NumberField } from '@/components/ui/number-field'
import { useNow } from '@/lib/data'

/** Where the year starts when nothing is known: most players here were born around it. */
const defaultYear = 2000
/** The server refuses a birth year that makes someone younger than 5 or older than 110. */
const youngest = 5
const oldest = 110

type Part = 'unknown' | `${number}`

function partOf(value: number | undefined): Part {
  return value === undefined ? 'unknown' : `${value}`
}

function numberOf(part: Part): number | undefined {
  return part === 'unknown' ? undefined : Number(part)
}

/**
 * A birth date to the precision known: the year alone, which is all most
 * organizers know, then the month and the day if they are. The year is typed or
 * stepped from 2000; month and day open once the part before them is set.
 */
export function BirthDateField({
  value,
  onChange,
  testId,
}: {
  value: BirthDate | undefined
  /** `null` clears it. */
  onChange: (value: BirthDate | null) => void
  testId: string
}) {
  const intl = useIntl()
  /* Names the group by the legend's words alone, not the "?" inside it. */
  const legendId = useId()
  const parts: BirthDateParts | undefined = value === undefined ? undefined : birthDateParts(value)
  const thisYear = Number(useNow().slice(0, 4))
  const minYear = thisYear - oldest
  const maxYear = thisYear - youngest
  function save(next: BirthDateParts | null): void {
    const date = next === null ? null : birthDateOf(next)
    if (date !== (value ?? null)) onChange(date)
  }

  /** A new year keeps the month, and the day only where that month has it. */
  function withYear(year: number): BirthDateParts {
    const month = parts?.month
    if (month === undefined) return { year }
    const day = parts?.day
    return day === undefined || day > daysInMonth(year, month)
      ? { year, month }
      : { year, month, day }
  }

  const unknown = {
    value: 'unknown' as const,
    label: intl.formatMessage({ id: 'details.birthDate.unknown' }),
  }
  const monthOptions = [
    unknown,
    ...Array.from({ length: 12 }, (_, index) => ({
      value: partOf(index + 1),
      label: intl.formatDate(Date.UTC(2000, index, 1), { month: 'long', timeZone: 'UTC' }),
    })),
  ]
  const dayCount = parts?.month === undefined ? 0 : daysInMonth(parts.year, parts.month)
  const dayOptions = [
    unknown,
    ...Array.from({ length: dayCount }, (_, index) => ({
      value: partOf(index + 1),
      label: String(index + 1),
    })),
  ]

  return (
    <fieldset aria-labelledby={legendId} className="flex flex-col gap-1.5" data-testid={testId}>
      <legend className="mb-1.5 flex items-center gap-1 text-sm font-semibold">
        <span id={legendId}>
          <FormattedMessage id="details.birthDate" />
        </span>
        <FieldHelp
          label={intl.formatMessage({ id: 'details.birthDate' })}
          help={intl.formatMessage({ id: 'details.birthDate.hint' })}
        />
      </legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <NumberField
          label={intl.formatMessage({ id: 'details.birthYear' })}
          value={parts?.year}
          min={minYear}
          max={maxYear}
          start={defaultYear}
          decreaseLabel={intl.formatMessage({ id: 'details.birthYear.earlier' })}
          increaseLabel={intl.formatMessage({ id: 'details.birthYear.later' })}
          data-testid={`${testId}-year`}
          onValueChange={(year) => {
            save(year === null ? null : withYear(year))
          }}
        />
        <Combobox<Part>
          label={intl.formatMessage({ id: 'details.birthMonth' })}
          value={partOf(parts?.month)}
          disabled={parts === undefined}
          options={monthOptions}
          data-testid={`${testId}-month`}
          onValueChange={(next) => {
            if (parts === undefined) return
            const month = numberOf(next)
            if (month === undefined) {
              save({ year: parts.year })
              return
            }
            const day = parts.day
            save(
              day === undefined || day > daysInMonth(parts.year, month)
                ? { year: parts.year, month }
                : { year: parts.year, month, day },
            )
          }}
        />
        <Combobox<Part>
          label={intl.formatMessage({ id: 'details.birthDay' })}
          value={partOf(parts?.day)}
          disabled={parts?.month === undefined}
          options={dayOptions}
          data-testid={`${testId}-day`}
          onValueChange={(next) => {
            if (parts?.month === undefined) return
            const day = numberOf(next)
            save(
              day === undefined
                ? { year: parts.year, month: parts.month }
                : { year: parts.year, month: parts.month, day },
            )
          }}
        />
      </div>
    </fieldset>
  )
}
