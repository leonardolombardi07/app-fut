import { type IntlShape } from 'react-intl'
import { quickRange, type Period } from './period'

export type PeriodOption = { period: Period; label: string }

/**
 * The period chips of the statistics' filters: this year first even before
 * its first day is played, the month just played and the one before (what
 * people ask about after a game day), the last twelve months, the earlier
 * years with a game, everything.
 */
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
