import { teamRoster, type Competition } from './competition'
import { type TeamId } from './ids'
import { type Match, type MatchEvent } from './match'

/*
 * One championship game, before and after it is played: whether it may start
 * (its teams have people), and what resetting it takes back (C13.9, C13.11).
 */

/** Whether a game may start: both teams are in the championship and have people on them. */
export type GameReadiness =
  | { ready: true }
  /** The teams of the game still with nobody on them, home first. */
  | { ready: false; empty: readonly TeamId[] }

/**
 * A championship game needs its two teams made first: goals and assists go
 * only to the people placed in them, so a game between empty teams would
 * credit nobody. A bare score afterwards stays valid; this is about starting.
 */
export function gameReadiness(competition: Competition, match: Match): GameReadiness {
  const empty = [match.homeTeamId, match.awayTeamId].filter((id) => {
    const team = competition.teams.find((row) => row.id === id)
    return team === undefined || teamRoster(team).length === 0
  })
  return empty.length === 0 ? { ready: true } : { ready: false, empty }
}

/** Lines that are about other lines: they fall with what they point at. */
const aboutOthers: ReadonlySet<MatchEvent['type']> = new Set<MatchEvent['type']>([
  'void',
  'claim',
  'confirm',
  'reject',
])

/**
 * The lines a reset voids: every official line that still stands, play,
 * lineups, a W.O., an abandonment and what decided a level game. Claims,
 * confirmations and voids go with what they point at. The log keeps them all.
 */
export function resetTargets(events: readonly MatchEvent[]): MatchEvent[] {
  const official = events.filter((event) => event.status === 'official')
  const voided = new Set(
    official.flatMap((event) => (event.type === 'void' ? [event.targetId] : [])),
  )
  return official.filter((event) => !aboutOthers.has(event.type) && !voided.has(event.id))
}

/**
 * Whether a game can go back to before kick-off: it started, was entered or
 * has a W.O. Nothing else about it changes (date, court, the reinforcements
 * asked for). Also a final entered wrong: the championship then has no
 * champion again and is running until the game has a new result.
 */
export function mayResetGame(match: Match, events: readonly MatchEvent[]): boolean {
  if (match.status === 'discarded') return false
  if (match.context.kind !== 'competition') return false
  return match.status !== 'scheduled' || resetTargets(events).length > 0
}
