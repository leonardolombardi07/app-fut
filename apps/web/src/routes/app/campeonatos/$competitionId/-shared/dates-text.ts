import { datesOf, localInstant, wholeDays, type Competition } from '@repo/domain'
import { useIntl } from 'react-intl'

type Dated = Pick<Competition, 'startsAt' | 'endsAt' | 'timeZone'>

/**
 * A championship's start and end in words, on its own clock whatever clock
 * the reader has: the two as one range, and each alone for "between X and Y".
 * Days alone while it names no hour (it runs whole days); the hours once it does.
 */
export function useDatesText(competition: Dated): { range: string; start: string; end: string } {
  const intl = useIntl()
  const { timeZone } = competition
  const whole = wholeDays(datesOf(competition))
  const start = localInstant(competition.startsAt, timeZone)
  const end = localInstant(competition.endsAt, timeZone)
  const hours = whole ? {} : ({ hour: '2-digit', minute: '2-digit' } as const)
  return {
    range: intl.formatDateTimeRange(start, end, {
      timeZone,
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      ...hours,
    }),
    start: intl.formatDate(start, { timeZone, day: 'numeric', month: 'short', ...hours }),
    end: intl.formatDate(end, { timeZone, day: 'numeric', month: 'short', ...hours }),
  }
}
