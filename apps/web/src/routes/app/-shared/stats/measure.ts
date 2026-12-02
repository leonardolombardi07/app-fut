import { type DayStats } from '@repo/domain'
import { useIntl } from 'react-intl'
import { useFormat } from '@/lib/format'

/** What a day is measured by in the charts. */
export type DayMeasure =
  | 'players'
  | 'matches'
  | 'goals'
  | 'assists'
  | 'minutes'
  | 'goalsPerMatch'
  | 'averageMatch'
  | 'draws'
export const measures: readonly DayMeasure[] = [
  'players',
  'matches',
  'goals',
  'assists',
  'minutes',
  'goalsPerMatch',
  'averageMatch',
  'draws',
]

/** Adds what is known; `null` when none of the days knows it. */
function sumKnown(values: readonly (number | null)[]): number | null {
  const known = values.flatMap((value) => (value === null ? [] : [value]))
  return known.length === 0 ? null : known.reduce((sum, value) => sum + value, 0)
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

/**
 * The measure of one or more days that share a date (a pelada and a
 * championship's games). Rates are taken over the days together, never added.
 * `null` where nobody counted, as on a day nobody marked who came; `draws` is
 * a percentage from 0 to 100.
 */
export function measureOf(days: readonly DayStats[], measure: DayMeasure): number | null {
  switch (measure) {
    case 'players':
      return sumKnown(days.map((day) => day.players))
    case 'matches':
      return sumKnown(days.map((day) => day.matches))
    case 'goals':
      return sumKnown(days.map((day) => day.goals))
    case 'assists':
      return sumKnown(days.map((day) => day.assists))
    case 'minutes': {
      const timed = days.filter((day) => day.timedMatches > 0)
      return timed.length === 0 ? null : sum(timed.map((day) => day.minutes))
    }
    case 'averageMatch': {
      const timed = sum(days.map((day) => day.timedMatches))
      return timed === 0 ? null : sum(days.map((day) => day.minutes)) / timed
    }
    case 'goalsPerMatch': {
      const played = days.filter((day) => day.matches !== null)
      const matches = sum(played.map((day) => day.matches ?? 0))
      return matches === 0 ? null : sum(played.map((day) => day.goals ?? 0)) / matches
    }
    case 'draws': {
      const matches = sum(days.map((day) => day.matches ?? 0))
      return matches === 0 ? null : (sum(days.map((day) => day.draws)) / matches) * 100
    }
  }
}

/** A measure's value as it is read: a count, a duration, an average or a share. */
export function useMeasureFormat(): (value: number, measure: DayMeasure) => string {
  const intl = useIntl()
  const format = useFormat()
  return function formatMeasure(value, measure) {
    switch (measure) {
      case 'minutes':
      case 'averageMatch':
        return format.duration(value)
      case 'goalsPerMatch':
        return format.average(value)
      case 'draws':
        return format.percent(value)
      case 'players':
      case 'matches':
      case 'goals':
      case 'assists':
        return intl.formatNumber(value)
    }
  }
}
