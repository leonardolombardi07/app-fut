import { type ShootoutStyle } from '@repo/domain'
import { draftState, type DraftKick, type DraftSettle } from './decider-draft'
import { type ShootoutModel } from './use-shootout'

type Kicks = Extract<DraftSettle, { kind: 'kicks' }>

/**
 * The board in draft mode: the kicks of a shoot-out written down afterwards,
 * kept in the screen's draft and saved whole with it. Nothing is written here.
 */
export function useShootoutDraft(
  settle: Kicks,
  style: ShootoutStyle,
  onChange: (next: Kicks) => void,
): ShootoutModel {
  function change(kicks: readonly DraftKick[]): void {
    onChange({ ...settle, kicks })
  }
  return {
    style,
    bestOf: settle.bestOf,
    first: settle.first,
    kicks: settle.kicks.map((kick, index) => ({ ...kick, order: index + 1 })),
    state: draftState(settle),
    kick(side, outcome, keeperId) {
      change([...settle.kicks, { side, outcome, ...(keeperId === undefined ? {} : { keeperId }) }])
      return settle.kicks.length + 1
    },
    amend(order, next) {
      change(
        settle.kicks.map((kick, index) =>
          index + 1 === order
            ? {
                side: kick.side,
                outcome: next.outcome,
                ...(next.takerId === undefined ? {} : { takerId: next.takerId }),
                ...(next.keeperId === undefined ? {} : { keeperId: next.keeperId }),
              }
            : kick,
        ),
      )
    },
    remove(order) {
      change(settle.kicks.filter((_, index) => index + 1 !== order))
    },
    undo() {
      change(settle.kicks.slice(0, -1))
    },
  }
}
