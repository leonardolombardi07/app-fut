import { useMemo } from 'react'
import { useIntl, type IntlShape } from 'react-intl'
import { unknownValue } from './punctuation'

/** Dates are shown in the timezone set on the app's `intl`. */
export function useFormat() {
  const intl = useIntl()
  return useMemo(() => formatWith(intl), [intl])
}

/**
 * The same, outside React: a link preview made on the server says a day as
 * its screen does (`link-preview/preview.ts`).
 */
export function formatWith(intl: IntlShape) {
  return {
    /** Integer centavos as "R$ 30,00". */
    money(centavos: number): string {
      return intl.formatNumber(centavos / 100, { style: 'currency', currency: 'BRL' })
    },
    /** "quinta-feira, 20 de nov." */
    day(instant: string): string {
      return intl.formatDate(instant, { weekday: 'long', day: 'numeric', month: 'short' })
    },
    /** "qui., 20 de nov.": for lists. */
    shortDay(instant: string): string {
      return intl.formatDate(instant, { weekday: 'short', day: 'numeric', month: 'short' })
    },
    /** "quinta": the weekday without the "-feira" suffix. */
    weekday(instant: string): string {
      return intl.formatDate(instant, { weekday: 'long' }).replace('-feira', '')
    },
    /** "20 de nov." */
    date(instant: string): string {
      return intl.formatDate(instant, { day: 'numeric', month: 'short' })
    },
    /** The calendar month in the app's timezone, as "2026-11". */
    period(instant: string): string {
      const parts = intl.formatDateToParts(instant, { year: 'numeric', month: '2-digit' })
      const year = parts.find((part) => part.type === 'year')?.value ?? ''
      const month = parts.find((part) => part.type === 'month')?.value ?? ''
      return `${year}-${month}`
    },
    /** "21:00" */
    time(instant: string): string {
      return intl.formatTime(instant, { hour: '2-digit', minute: '2-digit' })
    },
    /**
     * When a refusal opens again (epoch ms) as "21:43", rounded up to the
     * whole minute: a time shown without seconds is never early.
     */
    retryTime(openAt: number): string {
      const minute = 60_000
      return intl.formatTime(Math.ceil(openAt / minute) * minute, {
        hour: '2-digit',
        minute: '2-digit',
      })
    },
    /** A 0 to 100 score: "87". An unknown one is a dash, never a zero. */
    score(value: number | null): string {
      return value === null ? unknownValue : intl.formatNumber(value, { maximumFractionDigits: 0 })
    },
    /** An average of scores, with one decimal: "87,7". */
    average(value: number): string {
      return intl.formatNumber(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    },
    /** Minutes, rounded to whole ones, as "45 min" or "1h05". */
    duration(minutes: number): string {
      const whole = Math.round(minutes)
      const past = whole % 60
      return intl.formatMessage(
        { id: 'common.duration' },
        {
          hours: Math.floor(whole / 60),
          minutes: whole,
          padded: String(past).padStart(2, '0'),
        },
      )
    },
    /** A 0 to 100 value as "85%". */
    percent(value: number): string {
      return intl.formatNumber(value / 100, { style: 'percent', maximumFractionDigits: 0 })
    },
  }
}

export type Format = ReturnType<typeof useFormat>
