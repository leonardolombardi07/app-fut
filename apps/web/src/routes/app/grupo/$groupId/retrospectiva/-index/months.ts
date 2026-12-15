import { useMemo } from 'react'
import { useIntl } from 'react-intl'

export type MonthNames = { short: (month: number) => string; long: (month: number) => string }

/** 0 is January. A month is named apart from any clock, so on UTC's. */
export function useMonths(): MonthNames {
  const intl = useIntl()
  return useMemo(() => {
    function named(month: number, style: 'short' | 'long'): string {
      const day = Date.UTC(2026, month, 15)
      return intl.formatDate(day, { month: style, timeZone: 'UTC' }).replace('.', '')
    }
    return {
      short: (month) => named(month, 'short'),
      long: (month) => named(month, 'long'),
    }
  }, [intl])
}
