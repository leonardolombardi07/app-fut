import {
  squadOf,
  type BoardPick,
  type BoardTarget,
  type TeamId,
  type TeamSheet,
} from '@repo/domain'
import { useMemo, useState, type PointerEvent, type ReactNode } from 'react'
import { DragGhost } from '../../../../-shared/drag/drag-ghost'
import { useDrag, type Point } from '../../../../-shared/drag/use-drag'
import { moved } from '../../../../-shared/team-board/team-actions'
import { nameOf, type Squad } from '../../../../-shared/use-squad'

/** Where a player can go in the list of places: another place, a teammate's, the bench. */
export const placeKeys = {
  player: (pick: BoardPick) => `player/${pick.teamId ?? 'waiting'}/${pick.playerId}`,
  slot: (teamId: TeamId, index: number) => `slot/${teamId}/${index}`,
  bench: (teamId: TeamId) => `bench/${teamId}`,
}

export type PlaceMoves = {
  /** Who was tapped and waits for where to go. */
  picked: BoardPick | undefined
  /** Who is in hand during a drag. */
  held: BoardPick | undefined
  /** What a drag is over now. */
  over: string | undefined
  /** A player tapped (or Enter on them): selects them, or moves the selected one there. */
  tap: (pick: BoardPick) => void
  /** A place or the bench tapped: the selected player goes there. False with nobody selected. */
  send: (key: string) => boolean
  press: (event: PointerEvent<HTMLElement>, pick: BoardPick) => void
  unselect: () => void
  /** Follows the pointer during a drag; render it once. */
  ghost: ReactNode
}

function targetsOf(teams: readonly TeamSheet[]): ReadonlyMap<string, BoardTarget> {
  const targets = new Map<string, BoardTarget>()
  for (const { id: teamId, lineup } of teams) {
    targets.set(placeKeys.bench(teamId), { kind: 'bench', teamId })
    lineup.slots.forEach((_playerId, index) => {
      targets.set(placeKeys.slot(teamId, index), { kind: 'slot', teamId, index })
    })
    for (const playerId of squadOf(lineup)) {
      const pick = { playerId, teamId }
      targets.set(placeKeys.player(pick), { kind: 'player', pick })
    }
  }
  return targets
}

/**
 * Moving people between the places of the two sides in a list, as the lineup
 * editor does on a pitch: drag a row onto another place, a teammate or the
 * bench; or tap a player and then where they go; Enter and Space are taps.
 * Every way ends in the same domain move (`moved`), sent as an edit.
 */
export function usePlaceMoves(
  teams: readonly TeamSheet[],
  squad: Squad,
  onEdit: (teams: TeamSheet[]) => void,
): PlaceMoves {
  const [tapped, setTapped] = useState<BoardPick>()
  const targets = useMemo(() => targetsOf(teams), [teams])
  /* A selection someone else's move made stale is no selection. */
  const picked = tapped && targets.has(placeKeys.player(tapped)) ? tapped : undefined

  function apply(pick: BoardPick, key: string): void {
    const target = targets.get(key)
    setTapped(undefined)
    if (!target) return
    const edit = moved([...teams], squad, pick, target)
    if (edit) onEdit(edit.teams)
  }

  const drag = useDrag<BoardPick, { key: string }>({
    locate(_pick: BoardPick, point: Point) {
      const under = document.elementFromPoint(point.x, point.y)
      const key = under?.closest<HTMLElement>('[data-place-drop]')?.dataset.placeDrop
      return key === undefined ? undefined : { key }
    },
    onDrop(pick, { key }) {
      apply(pick, key)
    },
  })

  const held = drag.active?.item
  return {
    picked,
    held,
    over: drag.active?.drop?.key,
    tap(pick) {
      if (picked?.playerId === pick.playerId && picked.teamId === pick.teamId) setTapped(undefined)
      else if (picked) apply(picked, placeKeys.player(pick))
      else setTapped(pick)
    },
    send(key) {
      if (!picked) return false
      apply(picked, key)
      return true
    },
    press: drag.press,
    unselect() {
      setTapped(undefined)
    },
    ghost: held ? (
      <DragGhost ghostRef={drag.ghostRef} tilted>
        <span className="rounded-full border-2 border-text bg-surface px-3 py-1.5 text-sm font-semibold shadow-lg">
          {nameOf(squad, held.playerId)}
        </span>
      </DragGhost>
    ) : null,
  }
}
