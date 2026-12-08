import { type IntlShape } from 'react-intl'
import { quickRange, type Period } from './period'

export type PeriodOption = { period: Period; label: string }

/** This year first even before its first day is played; earlier years only with a game. */
export function periodOptions(
  intl: IntlShape,
  today: Date,
  years: readonly number[],
): readonly PeriodOption[] {
  const thisYear = today.getFullYear()
  return [
    { period: { kind: 'year', year: thisYear }, label: String(thisYear) },
    {
      period: quickRange('thisMonth', today),
      label: intl.formatMessage({ id: 'stats.period.thisMonth' }),
    },
    {
      period: quickRange('lastMonth', today),
      label: intl.formatMessage({ id: 'stats.period.lastMonth' }),
    },
    { period: { kind: 'lastYear' }, label: intl.formatMessage({ id: 'stats.period.lastYear' }) },
    ...years
      .filter((year) => year < thisYear)
      .map((year) => ({ period: { kind: 'year', year } as const, label: String(year) })),
    { period: { kind: 'all' }, label: intl.formatMessage({ id: 'stats.period.all' }) },
  ]
}
