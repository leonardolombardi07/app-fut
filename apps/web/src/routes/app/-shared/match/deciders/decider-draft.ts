import {
  shootoutState,
  type KickOutcome,
  type PlayerId,
  type Score,
  type ShootoutState,
  type ShootoutStyle,
  type Side,
  type TeamId,
} from '@repo/domain'
import { type DeciderInput } from '@/lib/data'

/*
 * What settled a level game, as a screen holds it before saving
 * (design/match-deciders.md section 3.4), and its mapping to the commands'
 * `DeciderInput`. The data layer never knows this draft.
 */

/** One kick of a shoot-out written down kick by kick. */
export type DraftKick = {
  side: Side
  outcome: KickOutcome
  takerId?: PlayerId
  keeperId?: PlayerId
}

export type DraftSettle =
  | { kind: 'none' }
  | { kind: 'score'; home: number; away: number }
  | { kind: 'kicks'; bestOf: number; first: Side; kicks: readonly DraftKick[] }
  | { kind: 'winner'; side: Side; by: 'penalties' | 'lots' }

export type DeciderDraft = {
  extraTime: 'none' | 'full' | 'goldenGoal'
  /** Goals scored in extra time. `null`: not said (the period is stored `untracked`). */
  extraGoals: Score | null
  style: ShootoutStyle
  settle: DraftSettle
}

export const emptyDecider: DeciderDraft = {
  extraTime: 'none',
  extraGoals: null,
  style: 'penalty',
  settle: { kind: 'none' },
}

/** The state of kicks written down one by one. */
export function draftState(settle: Extract<DraftSettle, { kind: 'kicks' }>): ShootoutState {
  return shootoutState(
    settle.kicks.map((kick) => ({ side: kick.side, scored: kick.outcome === 'scored' })),
    settle.bestOf,
    settle.first,
  )
}

/** Why the draft cannot be saved as it is, if it cannot. Only a level game's shoot-out is read. */
export function draftProblem(draft: DeciderDraft, level: boolean): 'level' | 'open' | undefined {
  if (!level) return undefined
  const { settle } = draft
  if (settle.kind === 'score' && settle.home === settle.away && settle.home > 0) return 'level'
  if (settle.kind === 'kicks' && draftState(settle).winner === undefined) return 'open'
  return undefined
}

/**
 * The draft as the commands take it. `level`: what the game settles is level,
 * so a shoot-out or a call means something; otherwise only extra time is kept.
 * `goalsCreated`: the goals are created in the same save (a quick sheet), so
 * extra time with no goals said is `untracked`; on a game already written
 * down, which goals were in it is said on each goal.
 */
export function deciderInputOf(
  draft: DeciderDraft,
  teams: Record<Side, TeamId>,
  options: { level: boolean; goalsCreated: boolean; bestOf: number },
): DeciderInput {
  const input: DeciderInput = {}
  if (draft.extraTime !== 'none') {
    input.period = {
      ...(draft.extraTime === 'goldenGoal' ? { goldenGoal: true as const } : {}),
      ...(options.goalsCreated && draft.extraGoals === null ? { untracked: true as const } : {}),
    }
  }
  if (!options.level) return input
  const { settle } = draft
  const style = draft.style === 'running' ? { style: 'running' as const } : {}
  switch (settle.kind) {
    case 'none':
      return input
    case 'score':
      if (settle.home === settle.away) return input
      input.shootout = {
        ...style,
        bestOf: options.bestOf,
        score: { home: settle.home, away: settle.away },
      }
      return input
    case 'kicks':
      if (draftState(settle).winner === undefined) return input
      input.shootout = {
        ...style,
        bestOf: settle.bestOf,
        first: teams[settle.first],
        kicks: settle.kicks.map((kick) => ({
          teamId: teams[kick.side],
          outcome: kick.outcome,
          ...(kick.takerId === undefined ? {} : { takerId: kick.takerId }),
          ...(kick.keeperId === undefined ? {} : { keeperId: kick.keeperId }),
        })),
      }
      return input
    case 'winner':
      input.decider = {
        teamId: teams[settle.side],
        ...(settle.by === 'lots' ? { by: 'lots' } : {}),
      }
      return input
  }
}

/** The extra-time goals as `recordResult` takes them: said, and only with extra time. */
export function extraGoalsOf(draft: DeciderDraft): Score | undefined {
  return draft.extraTime === 'none' || draft.extraGoals === null ? undefined : draft.extraGoals
}

/** The draft with no extra-time goals above what each side scored. */
export function withinScore(draft: DeciderDraft, score: Score): DeciderDraft {
  const goals = draft.extraGoals
  if (goals === null || (goals.home <= score.home && goals.away <= score.away)) return draft
  return {
    ...draft,
    extraGoals: { home: Math.min(goals.home, score.home), away: Math.min(goals.away, score.away) },
  }
}
