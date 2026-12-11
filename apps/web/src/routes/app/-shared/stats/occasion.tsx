import {
  dayOf,
  occasionKey,
  type CompetitionId,
  type DayStats,
  type Occasion,
  type SessionId,
} from '@repo/domain'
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

/**
 * The days whose pages the viewer cannot open: those of a group they are not
 * in (left, or played in as a guest). They are shown, never linked.
 */
export type ClosedDays = {
  sessions: ReadonlySet<SessionId>
  competitions: ReadonlySet<CompetitionId>
}

/** Without `closed`, every day opens: a group's own screens are read by its members. */
export function opensOccasion(occasion: Occasion, closed: ClosedDays | undefined): boolean {
  if (closed === undefined) return true
  return occasion.kind === 'session'
    ? !closed.sessions.has(occasion.sessionId)
    : !closed.competitions.has(occasion.competitionId)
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
