import {
  reinforcementsOf,
  withReinforcement,
  withoutReinforcement,
  type Match,
  type PlayerId,
  type TeamSheet,
} from '@repo/domain'
import { correctLineups } from '@/lib/data'

/*
 * A lineup fix (architecture.md 18 "Reforcos"). Confirmed first, like any
 * correction of who played.
 */

/** To this match alone. */
export function reinforceMatch(
  match: Match,
  side: TeamSheet,
  playerId: PlayerId,
): Promise<boolean> {
  return correct(match, withReinforcement(side, playerId))
}

/** They leave its lineup with the mark. */
export function dropFromMatch(match: Match, side: TeamSheet, playerId: PlayerId): Promise<boolean> {
  return correct(match, withoutReinforcement(side, playerId))
}

function correct(match: Match, next: TeamSheet): Promise<boolean> {
  return correctLineups({
    matchId: match.id,
    changes: [{ teamId: next.id, lineup: next.lineup, reinforcements: reinforcementsOf(next) }],
  })
}
