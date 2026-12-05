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
 * A reforco for one match that already has its sides: a lineup fix that adds
 * them and marks them (architecture.md section 18, "Reforcos"). Confirmed
 * first and undoable, like any correction of who played.
 */

/** Adds someone to one side of this match alone, marked as a reforco. */
export function reinforceMatch(
  match: Match,
  side: TeamSheet,
  playerId: PlayerId,
): Promise<boolean> {
  return correct(match, withReinforcement(side, playerId))
}

/** Takes a reforco off one side of this match: they leave its lineup with the mark. */
export function dropFromMatch(match: Match, side: TeamSheet, playerId: PlayerId): Promise<boolean> {
  return correct(match, withoutReinforcement(side, playerId))
}

function correct(match: Match, next: TeamSheet): Promise<boolean> {
  return correctLineups({
    matchId: match.id,
    changes: [{ teamId: next.id, lineup: next.lineup, reinforcements: reinforcementsOf(next) }],
  })
}
