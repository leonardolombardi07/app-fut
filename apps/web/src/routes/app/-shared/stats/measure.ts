import { type DayStats } from '@repo/domain'

/** What a day is measured by in the charts. */
export type DayMeasure = 'players' | 'goals' | 'matches'
export const measures: readonly DayMeasure[] = ['players', 'goals', 'matches']

/** `null` where nobody counted, as on a day nobody marked who came. */
export function measureOf(day: DayStats, measure: DayMeasure): number | null {
  switch (measure) {
    case 'players':
      return day.players
    case 'goals':
      return day.goals
    case 'matches':
      return day.matches
  }
}
