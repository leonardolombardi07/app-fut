import {
  type KickEvent,
  type KickOutcome,
  type Match,
  type PlayerId,
  type Shootout,
  type ShootoutState,
  type ShootoutStyle,
  type Side,
} from '@repo/domain'
import { amendKick, recordKick, removeKick, undoLastKick } from '@/lib/data'

/** A kick as the board shows it, live or in a draft. `order` is its place, from 1, both sides together. */
export type BoardKick = {
  order: number
  side: Side
  outcome: KickOutcome
  takerId?: PlayerId | undefined
  keeperId?: PlayerId | undefined
}

/** What a kick says once taken, as an edit gives it. */
export type KickChange = {
  outcome: KickOutcome
  takerId: PlayerId | undefined
  keeperId: PlayerId | undefined
}

/**
 * One set of props behind the board's two write modes
 * (design/match-deciders.md 3.2): live, where each tap goes through the data
 * layer, and a draft, kept on the screen and saved whole.
 */
export type ShootoutModel = {
  style: ShootoutStyle
  bestOf: number
  first: Side | undefined
  kicks: readonly BoardKick[]
  state: ShootoutState
  /** Writes a kick for `side`; resolves at once to its order. */
  kick: (side: Side, outcome: KickOutcome, keeperId: PlayerId | undefined) => number
  amend: (order: number, change: KickChange) => void
  remove: (order: number) => void
  undo: () => void
}

/**
 * The live board over a standing shoot-out played kick by kick. A new kick's
 * order is the highest standing order plus 1. Every write is optimistic, as
 * a goal's.
 */
export function useShootout(
  match: Pick<Match, 'id' | 'homeTeamId' | 'awayTeamId'>,
  shootout: Shootout & { state: ShootoutState },
): ShootoutModel {
  const teams: Record<Side, Match['homeTeamId']> = {
    home: match.homeTeamId,
    away: match.awayTeamId,
  }
  function lineOf(order: number): KickEvent | undefined {
    return shootout.kicks.find((kick) => kick.order === order)
  }
  return {
    style: shootout.style,
    bestOf: shootout.bestOf,
    first: shootout.first,
    kicks: shootout.kicks,
    state: shootout.state,
    kick(side, outcome, keeperId) {
      const order = shootout.kicks.reduce((max, kick) => Math.max(max, kick.order), 0) + 1
      void recordKick({
        matchId: match.id,
        shootoutId: shootout.eventId,
        teamId: teams[side],
        order,
        outcome,
        ...(keeperId === undefined ? {} : { keeperId }),
      })
      return order
    },
    amend(order, change) {
      const line = lineOf(order)
      if (!line) return
      void amendKick({
        kick: line,
        content: {
          teamId: line.teamId,
          outcome: change.outcome,
          ...(change.takerId === undefined ? {} : { takerId: change.takerId }),
          ...(change.keeperId === undefined ? {} : { keeperId: change.keeperId }),
        },
      })
    },
    remove(order) {
      const line = lineOf(order)
      if (line) void removeKick(line)
    },
    undo() {
      undoLastKick({ matchId: match.id })
    },
  }
}
