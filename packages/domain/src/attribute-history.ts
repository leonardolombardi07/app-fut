import { z } from 'zod'
import { Attributes, overallOf } from './attributes'
import { AttributeChangeId, GroupId, Instant, MembershipId, PlayerId } from './ids'
import { type Position } from './player'
import { type SkillScore } from './score'

/*
 * The log of attribute edits, and what it says about a player's overall: did
 * it go up or down the last time the organizers moved it, and by how much.
 *
 * Append-only. The membership keeps the attributes as they are now; each edit
 * adds one line with the attributes before and after it, stamped by the server.
 * The diff is projected from the log and never stored.
 */

export const AttributeChange = z.object({
  id: AttributeChangeId,
  groupId: GroupId,
  membershipId: MembershipId,
  /** Whose attributes, so screens that list players need no join through the membership. */
  playerId: PlayerId,
  before: Attributes,
  after: Attributes,
  by: PlayerId,
  at: Instant,
})
export type AttributeChange = z.infer<typeof AttributeChange>

/**
 * Edits of one player closer together than this are one change. The editor
 * saves on every step of a slider or keystroke, so without it the diff would
 * only ever be the last step.
 */
export const editBurstGapMs = 30 * 60 * 1000

/** The last time a player's overall moved: from what, to what, and when. */
export type OverallChange = {
  from: SkillScore
  to: SkillScore
  /** `to - from`; never 0, since a change that went nowhere is not one. */
  delta: number
  /** When the edits that made it ended. */
  at: Instant
}

/** Edits of one membership, grouped into bursts, oldest first. */
function burstsOf(changes: readonly AttributeChange[]): AttributeChange[][] {
  const sorted = [...changes].sort((a, b) => a.at.localeCompare(b.at))
  const bursts: AttributeChange[][] = []
  let previous: AttributeChange | undefined
  for (const change of sorted) {
    const current = bursts.at(-1)
    if (current && previous && Date.parse(change.at) - Date.parse(previous.at) < editBurstGapMs) {
      current.push(change)
    } else {
      bursts.push([change])
    }
    previous = change
  }
  return bursts
}

/**
 * How one player's overall last moved, read from their own edits. Both sides
 * are taken at the player's current position, so moving them to another
 * position is not a rise or a fall. An edit that was undone, or that moved
 * details without moving the overall, is skipped for the one before it. A
 * first rating is no change: unknown is not zero. `null` when nothing moved.
 */
export function lastOverallChange(
  changes: readonly AttributeChange[],
  position: Position,
): OverallChange | null {
  const bursts = burstsOf(changes)
  for (let index = bursts.length - 1; index >= 0; index--) {
    const burst = bursts[index]
    const first = burst?.[0]
    const last = burst?.at(-1)
    if (!first || !last) continue
    const from = overallOf(first.before, position)
    const to = overallOf(last.after, position)
    if (from === null || to === null) return null
    if (from !== to) return { from, to, delta: to - from, at: last.at }
  }
  return null
}

/**
 * The last change of everyone in a log, by player. `positionOf` says where
 * each one plays now; a player it does not know is left out.
 */
export function lastOverallChanges(
  changes: readonly AttributeChange[],
  positionOf: (playerId: PlayerId) => Position | undefined,
): Map<PlayerId, OverallChange> {
  const byPlayer = new Map<PlayerId, AttributeChange[]>()
  for (const change of changes) {
    const list = byPlayer.get(change.playerId)
    if (list) list.push(change)
    else byPlayer.set(change.playerId, [change])
  }
  const result = new Map<PlayerId, OverallChange>()
  for (const [playerId, list] of byPlayer) {
    const position = positionOf(playerId)
    if (position === undefined) continue
    const change = lastOverallChange(list, position)
    if (change) result.set(playerId, change)
  }
  return result
}
