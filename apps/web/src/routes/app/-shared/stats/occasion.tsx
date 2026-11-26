import { dayOf, occasionKey, type DayStats, type Occasion } from '@repo/domain'
import { linkOptions } from '@tanstack/react-router'

/**
 * Where a link to an occasion leads: the pelada, or the championship's games.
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

/** When an occasion started, from the period's days; `undefined` when unknown. */
export function startOf(days: readonly DayStats[], occasion: Occasion): string | undefined {
  return dayOf(days, occasion)?.startsAt ?? undefined
}

/** A day with a date: what a calendar or a bar per day can place. */
export type DatedDay = DayStats & { startsAt: string }

export function isDated(day: DayStats): day is DatedDay {
  return day.startsAt !== null
}

/** A day's key, stable across renders, for lists. */
export function dayKey(day: DayStats): string {
  return occasionKey(day.occasion)
}
