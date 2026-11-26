import { type PlayerId } from './ids'
import {
  creditedGoals,
  effectiveEvents,
  outcomeOf,
  participantsOf,
  scoreOf,
  sideStart,
  sides,
  type Match,
  type MatchEvent,
} from './match'

/*
 * How someone did in one match, from 3 to 10, out of only what was recorded.
 * It is derived and never stored, and it feeds nothing: not the rating, not
 * the balancer. A placeholder formula, like the rating's: the screens depend
 * on the shape, and show these numbers as the explanation.
 */

export const performanceRules = {
  base: 6,
  goal: 1,
  assist: 0.6,
  win: 0.5,
  loss: -0.3,
  /** For whoever started in goal. */
  cleanSheet: 1,
  /** For whoever started in goal, per goal against after the first. */
  conceded: -0.25,
  yellow: -0.5,
  red: -2,
  lowest: 3,
  highest: 10,
} as const

export type Performance = {
  score: number
  goals: number
  assists: number
  yellow: number
  red: number
  cameIn: boolean
  wentOut: boolean
}

export type PerformanceBand = 'high' | 'middle' | 'low'

/** An ordinary night is `middle`; `low` takes more than losing. */
export function performanceBand(score: number): PerformanceBand {
  return score >= 7 ? 'high' : score < 5 ? 'low' : 'middle'
}

/**
 * Everyone who played the match. Empty when no lineups were recorded: with
 * nobody known to have played there is nobody to score.
 */
export function matchPerformances(
  match: Match,
  events: readonly MatchEvent[],
): Map<PlayerId, Performance> {
  const rules = performanceRules
  const played = participantsOf(match, events)
  const result = new Map<PlayerId, Performance>()
  for (const id of [...played.home, ...played.away]) {
    result.set(id, {
      score: rules.base,
      goals: 0,
      assists: 0,
      yellow: 0,
      red: 0,
      cameIn: false,
      wentOut: false,
    })
  }

  for (const goal of creditedGoals(events)) {
    const scorer = goal.scorerId === undefined ? undefined : result.get(goal.scorerId)
    if (scorer) scorer.goals += 1
    const assister = goal.assistId === undefined ? undefined : result.get(goal.assistId)
    if (assister) assister.assists += 1
  }
  for (const event of effectiveEvents(events)) {
    if (event.type === 'card') {
      const carded = result.get(event.playerId)
      if (carded) carded[event.card] += 1
    } else if (event.type === 'substitution') {
      const { change } = event
      if (change.kind === 'swap' || change.kind === 'in') {
        const entered = result.get(change.inId)
        if (entered) entered.cameIn = true
      }
      if (change.kind === 'swap' || change.kind === 'out') {
        const left = result.get(change.outId)
        if (left) left.wentOut = true
      }
    }
  }

  const score = scoreOf(match, events)
  const finished = match.status === 'finished'
  const outcome = outcomeOf(score)
  for (const side of sides) {
    const keeperId = sideStart(match, events, side)?.lineup.slots[0]
    for (const id of played[side]) {
      const row = result.get(id)
      if (!row) continue
      let value =
        rules.base +
        row.goals * rules.goal +
        row.assists * rules.assist +
        row.yellow * rules.yellow +
        row.red * rules.red
      /* Only a finished match has a winner or a clean sheet. */
      if (finished && outcome !== 'draw') value += outcome === side ? rules.win : rules.loss
      if (id === keeperId) {
        const against = side === 'home' ? score.away : score.home
        if (against > 1) value += (against - 1) * rules.conceded
        else if (against === 0 && finished) value += rules.cleanSheet
      }
      row.score = Math.round(Math.min(rules.highest, Math.max(rules.lowest, value)) * 10) / 10
    }
  }
  return result
}
