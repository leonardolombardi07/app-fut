import { dayOf, occasionKey, type DayStats, type Occasion } from '@repo/domain'
import { linkOptions } from '@tanstack/react-router'

/**
 * Every place that names a day of the statistics spreads it into a `Link`, so
 * a championship's day never leads to a pelada page.
 */
export function occasionLink(occasion: Occasion) {
  switch (occasion.kind) {
    case 'session':
      return linkOptions({
        to: '/app/pelada/$sessionId',
        params: { sessionId: occasion.sessionId },
      })
    case 'competition':
      return linkOptions({
        to: '/app/campeonatos/$competitionId/jogos',
        params: { competitionId: occasion.competitionId },
      })
  }
}

export function startOf(days: readonly DayStats[], occasion: Occasion): string | undefined {
  return dayOf(days, occasion)?.startsAt ?? undefined
}

export type DatedDay = DayStats & { startsAt: string }

export function isDated(day: DayStats): day is DatedDay {
  return day.startsAt !== null
}

export function dayKey(day: DayStats): string {
  return occasionKey(day.occasion)
}
