import { competitionTimeZone, type PlayerHistoryDay } from '@repo/domain'
import { useIntl } from 'react-intl'

/** `weekday` is absent for a day with no date. */
export type DayWords = { title: string; date: string; weekday: string | undefined }

/** What a day is called and when it was, a championship's on its own clock. */
export function useDayWords(): (day: PlayerHistoryDay) => DayWords {
  const intl = useIntl()
  return (day) => {
    const title =
      day.session?.name ??
      day.competition?.name ??
      intl.formatMessage({ id: 'retrospective.bestDay.session' })
    if (day.startsAt === null) {
      return {
        title,
        date: intl.formatMessage({ id: 'retrospective.bestDay.undated' }),
        weekday: undefined,
      }
    }
    const clock =
      day.competition === undefined ? {} : { timeZone: competitionTimeZone(day.competition) }
    return {
      title,
      date: intl.formatDate(day.startsAt, { day: 'numeric', month: 'long', ...clock }),
      weekday: intl.formatDate(day.startsAt, { weekday: 'long', ...clock }),
    }
  }
}
