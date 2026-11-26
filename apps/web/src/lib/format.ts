import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import { unknownValue } from './punctuation'

/**
 * Locale-aware formatters for the values the app shows everywhere. Dates are
 * shown in the timezone set on the IntlProvider.
 */
export function useFormat() {
  const intl = useIntl()
  return useMemo(
    () => ({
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
      /** A 0 to 100 score: "87". An unknown one is a dash, never a zero. */
      score(value: number | null): string {
        return value === null
          ? unknownValue
          : intl.formatNumber(value, { maximumFractionDigits: 0 })
      },
      /** An average of scores, with one decimal: "87,7". */
      average(value: number): string {
        return intl.formatNumber(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
      },
      /** A 0 to 100 value as "85%". */
      percent(value: number): string {
        return intl.formatNumber(value / 100, { style: 'percent', maximumFractionDigits: 0 })
      },
    }),
    [intl],
  )
}

export type Format = ReturnType<typeof useFormat>
