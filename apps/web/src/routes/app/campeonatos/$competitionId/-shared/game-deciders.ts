import {
  deciderOf,
  maxShootoutKicks,
  noDecider,
  stageDeciderRule,
  stageOfMatch,
  tieLevelWith,
  type DeciderRule,
  type KnockoutTie,
  type Match,
  type Score,
  type ShootoutStyle,
} from '@repo/domain'
import { type Championship } from '@/lib/competition/use-championship'
import { tieOf } from '@/lib/competition/tie-of'
import { type ShootoutDefaults } from '../../../-shared/match/deciders/shootout-flow'

/**
 * What settles a level championship game (architecture.md section 11, "A level game: extra time, shoot-outs, golden goal"): its stage's rule, the tie it is a leg of, and whether a score would
 * leave what it settles level, its own score or, for a tie's last leg, the
 * aggregate (`tieLevelWith`, so no screen adds legs by itself).
 */
export function gameDeciders(
  championship: Championship,
  match: Match,
): {
  rule: DeciderRule
  tie: KnockoutTie | undefined
  levelWith: (score: Score) => boolean
  defaults: ShootoutDefaults
} {
  const { competition, view, events, matches } = championship
  const stage = stageOfMatch(competition, match)
  const tie = tieOf(view, match.id)
  const rule = stage === undefined ? noDecider : stageDeciderRule(stage, match, tie)
  /* The style the championship used last, else a kick from the spot. */
  const styles = matches.flatMap((game): ShootoutStyle[] => {
    const decider = deciderOf(game, events.get(game.id) ?? [])
    return decider?.kind === 'shootout' ? [decider.style] : []
  })
  return {
    rule,
    tie,
    levelWith(score) {
      if (tie === undefined || stage === undefined) return score.home === score.away
      return tieLevelWith(tie, score, events, stage.walkover) === true
    },
    defaults: {
      bestOf: maxShootoutKicks,
      style: styles.at(-1) ?? 'penalty',
      society: competition.format === 'society',
    },
  }
}
