import { type Stage, type TieRule } from './competition'
import { type MatchEventId, type MatchId, type PlayerId, type TeamId } from './ids'
import {
  extraTimeOf,
  inExtraTime,
  outcomeOf,
  scoreOf,
  scoringEvents,
  scoringSideOf,
  standingLines,
  type DeciderBy,
  type KickEvent,
  type Match,
  type MatchEvent,
  type Outcome,
  type Score,
  type ShootoutStyle,
  type Side,
} from './match'
import { type RotationRules } from './rotation-rules'

/*
 * How a level game is settled beyond normal time (design/match-deciders.md,
 * architecture.md section 11). `match.ts` keeps the schemas; this file reads
 * them. None of it changes the score: extra-time goals are goals, and a
 * shoot-out is shown apart from the score.
 */

export type ShootoutState = {
  taken: Record<Side, number>
  scored: Record<Side, number>
  winner: Side | undefined
  /** Who kicks next; `undefined` once decided. */
  next: Side | undefined
  /** The round of the next kick, from 1. */
  round: number
  /** Past the first `bestOf` kicks each: one kick each until they differ. */
  suddenDeath: boolean
}

/** What a standing shoot-out says. */
export type Shootout = {
  eventId: MatchEventId
  style: ShootoutStyle
  bestOf: number
  first: Side | undefined
  /** Its kicks in order, each on its side. Empty for a declared score. */
  kicks: readonly (KickEvent & { side: Side })[]
  /** `undefined` for a declared score. */
  state: ShootoutState | undefined
  /** Declared, or counted once the kicks decide it. `null` while it goes on. */
  score: Score | null
  winner: Side | undefined
}

export type Decider =
  | ({ kind: 'shootout' } & Shootout)
  /** Who won, with no shoot-out score: penalties nobody counted, or lots. */
  | { kind: 'call'; eventId: MatchEventId; by: DeciderBy; winner: Side }

export type MatchResult = {
  /** Every goal, extra time included: `scoreOf`. */
  score: Score
  /** `undefined`: no extra time. `goals`: those scored in it, `null` when untracked. */
  extraTime: { goldenGoal: boolean; goals: Score | null } | undefined
  /** The score when regular time ended. `score` itself without extra time; `null` when untracked. */
  regular: Score | null
  /** The standing decider, only while what the game settles is level. */
  decider: Decider | undefined
  /** Who won the game: the score's winner; on a level one, the decider's. `undefined`: nobody (yet). */
  winner: Side | undefined
}

export type MatchPhase = 'regular' | 'extraTime' | 'shootout'

type Teams = Pick<Match, 'homeTeamId' | 'awayTeamId'>

function sideOfTeam(match: Teams, teamId: TeamId): Side | undefined {
  if (teamId === match.homeTeamId) return 'home'
  if (teamId === match.awayTeamId) return 'away'
  return undefined
}

/** The side that has won by now, if any (the rule of the design's section 2.3). */
function decidedBy(
  taken: Record<Side, number>,
  scored: Record<Side, number>,
  bestOf: number,
): Side | undefined {
  if (taken.home >= bestOf && taken.away >= bestOf) {
    if (taken.home !== taken.away || scored.home === scored.away) return undefined
    return scored.home > scored.away ? 'home' : 'away'
  }
  function left(side: Side): number {
    return Math.max(0, bestOf - taken[side])
  }
  if (scored.home > scored.away + left('away')) return 'home'
  if (scored.away > scored.home + left('home')) return 'away'
  return undefined
}

/**
 * Pure: who is ahead, who kicks next, whether it is decided. Kicks after the
 * one that decides are ignored. Order is a help, never enforced: kicks out of
 * turn are counted as they are.
 */
export function shootoutState(
  kicks: readonly { side: Side; scored: boolean }[],
  bestOf: number,
  first: Side | undefined,
): ShootoutState {
  const taken: Record<Side, number> = { home: 0, away: 0 }
  const scored: Record<Side, number> = { home: 0, away: 0 }
  let winner: Side | undefined
  for (const kick of kicks) {
    taken[kick.side] += 1
    if (kick.scored) scored[kick.side] += 1
    winner = decidedBy(taken, scored, bestOf)
    if (winner !== undefined) break
  }
  const opener = first ?? kicks[0]?.side ?? 'home'
  const next =
    winner !== undefined
      ? undefined
      : taken.home === taken.away
        ? opener
        : taken.home < taken.away
          ? 'home'
          : 'away'
  return {
    taken,
    scored,
    winner,
    next,
    round: next === undefined ? Math.max(taken.home, taken.away) : taken[next] + 1,
    suddenDeath: winner === undefined && taken.home >= bestOf && taken.away >= bestOf,
  }
}

/** A shoot-out's standing kicks, by order; of two with one order, the later in the log. */
function kicksOf(
  match: Teams,
  events: readonly MatchEvent[],
  shootoutId: MatchEventId,
): (KickEvent & { side: Side })[] {
  const byOrder = new Map<number, KickEvent & { side: Side }>()
  for (const kick of standingLines(events, ['kick'])) {
    if (kick.shootoutId !== shootoutId) continue
    const side = sideOfTeam(match, kick.teamId)
    if (side !== undefined) byOrder.set(kick.order, { ...kick, side })
  }
  return [...byOrder.values()].sort((a, b) => a.order - b.order)
}

/**
 * The latest standing `shootout` or `decider`, whatever the score: for the
 * live screen and the editors. `matchResultOf` reads it only while level.
 */
export function deciderOf(match: Teams, events: readonly MatchEvent[]): Decider | undefined {
  const line = standingLines(events, ['shootout', 'decider']).at(-1)
  if (line === undefined) return undefined
  if (line.type === 'decider') {
    const winner = sideOfTeam(match, line.teamId)
    if (winner === undefined) return undefined
    return { kind: 'call', eventId: line.id, by: line.by ?? 'penalties', winner }
  }
  const first = line.first === undefined ? undefined : sideOfTeam(match, line.first)
  const base = {
    kind: 'shootout' as const,
    eventId: line.id,
    style: line.style ?? 'penalty',
    bestOf: line.bestOf,
    first,
  }
  if (line.score !== undefined) {
    const score = { home: line.score.home, away: line.score.away }
    const outcome = outcomeOf(score)
    return {
      ...base,
      kicks: [],
      state: undefined,
      score,
      winner: outcome === 'draw' ? undefined : outcome,
    }
  }
  const kicks = kicksOf(match, events, line.id)
  const state = shootoutState(
    kicks.map((kick) => ({ side: kick.side, scored: kick.outcome === 'scored' })),
    line.bestOf,
    first,
  )
  return {
    ...base,
    kicks,
    state,
    score: state.winner === undefined ? null : { ...state.scored },
    winner: state.winner,
  }
}

/**
 * The whole result of a game. `level`: whether what this game settles is
 * level. Default: its own score is. A knockout tie's last leg passes its
 * aggregate's (`tie.aggregate.home === tie.aggregate.away`, or `tieLevelWith`).
 */
export function matchResultOf(
  match: Teams,
  events: readonly MatchEvent[],
  options: { level?: boolean } = {},
): MatchResult {
  const score = scoreOf(match, events)
  const period = extraTimeOf(events)
  let extraTime: MatchResult['extraTime']
  let regular: Score | null = score
  if (period !== undefined) {
    let goals: Score | null = null
    if (period.untracked !== true) {
      const counted: Score = { home: 0, away: 0 }
      for (const event of scoringEvents(events)) {
        if (!inExtraTime(event, events)) continue
        const side = scoringSideOf(match, event)
        if (side !== undefined) counted[side] += 1
      }
      goals = counted
    }
    extraTime = { goldenGoal: period.goldenGoal === true, goals }
    regular =
      goals === null ? null : { home: score.home - goals.home, away: score.away - goals.away }
  }
  const level = options.level ?? score.home === score.away
  const decider = level ? deciderOf(match, events) : undefined
  const outcome = outcomeOf(score)
  return {
    score,
    extraTime,
    regular,
    decider,
    winner: outcome === 'draw' ? decider?.winner : outcome,
  }
}

/** `shootout` when the latest standing decider is a shoot-out; else `extraTime` when one stands; else `regular`. */
export function phaseOf(match: Teams, events: readonly MatchEvent[]): MatchPhase {
  if (deciderOf(match, events)?.kind === 'shootout') return 'shootout'
  return extraTimeOf(events) === undefined ? 'regular' : 'extraTime'
}

/**
 * What statistics count a game as: the score's outcome, so a game won in a
 * shoot-out is a draw (design decision 1). Overruling that is a change here.
 */
export function statOutcomeOf(match: Teams, events: readonly MatchEvent[]): Outcome {
  return outcomeOf(scoreOf(match, events))
}

/** A player's shoot-out kicks: never goals, never in a rating. */
export type KickTally = { scored: number; missed: number; saves: number }

/**
 * Shoot-out kicks per player, over each match's standing shoot-out whatever
 * the score: `scored` and `missed` (saved or missed) for the taker, `saves`
 * for the keeper of a saved kick. A declared score has no kicks and credits nobody.
 */
export function kickTallies(
  matches: readonly Match[],
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>,
): Map<PlayerId, KickTally> {
  const tallies = new Map<PlayerId, KickTally>()
  function tallyOf(playerId: PlayerId): KickTally {
    let tally = tallies.get(playerId)
    if (!tally) {
      tally = { scored: 0, missed: 0, saves: 0 }
      tallies.set(playerId, tally)
    }
    return tally
  }
  for (const match of matches) {
    if (match.status === 'discarded') continue
    const decider = deciderOf(match, eventsByMatch.get(match.id) ?? [])
    if (decider?.kind !== 'shootout') continue
    for (const kick of decider.kicks) {
      if (kick.takerId !== undefined) {
        if (kick.outcome === 'scored') tallyOf(kick.takerId).scored += 1
        else tallyOf(kick.takerId).missed += 1
      }
      if (kick.outcome === 'saved' && kick.keeperId !== undefined) {
        tallyOf(kick.keeperId).saves += 1
      }
    }
  }
  return tallies
}

/* ------------------------------ What a rule offers ----------------------------- */

/** What may settle a level game. It prepares the screen; the log says what happened. */
export type DeciderRule = {
  extraTime: 'full' | 'goldenGoal' | undefined
  /** After a level score, and after extra time when there is one. `none`: the draw stands. */
  then: 'shootout' | 'betterPlaced' | 'none'
}

export const noDecider: DeciderRule = { extraTime: undefined, then: 'none' }

/**
 * A championship game: by its stage, and for a knockout only on a tie's last
 * leg. `tie` is the knockout tie the game belongs to (its `rule` is the
 * stage's `tie` or `final`); with none, nothing is offered.
 */
export function stageDeciderRule(
  stage: Stage,
  match: Pick<Match, 'context'>,
  tie: { rule: TieRule } | undefined,
): DeciderRule {
  switch (stage.kind) {
    case 'league':
    case 'groups':
    case 'swiss':
      return { extraTime: undefined, then: stage.shootout === undefined ? 'none' : 'shootout' }
    case 'knockout':
    case 'doubleElimination': {
      if (tie === undefined) return noDecider
      const leg = match.context.kind === 'competition' ? (match.context.leg ?? 1) : 1
      if (leg < tie.rule.legs) return noDecider
      return {
        extraTime: tie.rule.extraTime,
        then: tie.rule.level === 'penalties' ? 'shootout' : 'betterPlaced',
      }
    }
  }
}

/** A pelada's match: by the day's draw rule. */
export function sessionDeciderRule(rules: RotationRules): DeciderRule {
  switch (rules.draw) {
    case 'penalties':
      return { extraTime: undefined, then: 'shootout' }
    case 'goldenGoal':
      return { extraTime: 'goldenGoal', then: 'none' }
    case 'longerLeaves':
    case 'newerLeaves':
    case 'bothOut':
    case 'ask':
      return noDecider
  }
}

export type LevelOption = 'extraTime' | 'goldenGoal' | 'shootout' | 'end'

/** What the screen offers at the whistle on a level score, the first being the main button. Empty: end at once. */
export function levelOptions(rule: DeciderRule, extraTimePlayed: boolean): LevelOption[] {
  const shootout: LevelOption[] = rule.then === 'shootout' ? ['shootout'] : []
  if (rule.extraTime !== undefined && !extraTimePlayed) {
    return [rule.extraTime === 'full' ? 'extraTime' : 'goldenGoal', ...shootout, 'end']
  }
  return rule.then === 'shootout' ? ['shootout', 'end'] : []
}

/**
 * A pelada's whistle on a level score: always asked, with every way on the
 * card. The day's draw rule only says what comes first: the shoot-out or the
 * golden goal it names, else ending level, which is what its other rules do.
 */
export function sessionLevelOptions(rule: DeciderRule, extraTimePlayed: boolean): LevelOption[] {
  const ways: LevelOption[] = extraTimePlayed
    ? ['shootout']
    : ['shootout', 'goldenGoal', 'extraTime']
  const first = levelOptions(rule, extraTimePlayed)[0]
  if (first === undefined || first === 'end') return ['end', ...ways]
  return [first, ...ways.filter((way) => way !== first), 'end']
}
