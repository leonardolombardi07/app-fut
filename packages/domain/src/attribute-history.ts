import { z } from 'zod'
import {
  AttributeGroup,
  Attributes,
  attributesIn,
  detailValue,
  groupValue,
  groupsFor,
  overallOf,
  type AttributeName,
} from './attributes'
import {
  AttributeBatchId,
  AttributeChangeId,
  GroupId,
  Instant,
  MembershipId,
  PlayerId,
} from './ids'
import { type Position } from './player'
import { type SkillScore } from './score'

/*
 * The log of attribute edits, read as a player's snapshots: their attributes
 * as saved at a date. Diffs are between a snapshot and the one before it,
 * never added up over time (docs/architecture.md section 18, "Attribute
 * snapshots").
 *
 * Append-only. The membership keeps the attributes as they are now; each edit
 * adds one line with the attributes before and after it, stamped by the
 * server. A save from a table stamps all its lines with one `batchId`. Every
 * snapshot and every diff is projected from the log and never stored.
 */

export const AttributeChange = z.object({
  id: AttributeChangeId,
  groupId: GroupId,
  membershipId: MembershipId,
  /** Whose attributes, so screens that list players need no join through the membership. */
  playerId: PlayerId,
  before: Attributes,
  after: Attributes,
  /**
   * The save it was part of, when it was saved on purpose (a table's save, or
   * one save of the old app). Each such line is a snapshot of its own; lines
   * without one are live edits, grouped by time.
   */
  batchId: AttributeBatchId.optional(),
  by: PlayerId,
  at: Instant,
})
export type AttributeChange = z.infer<typeof AttributeChange>

/**
 * Live edits of one player closer together than this are one snapshot. The
 * editor saves on every settled slider step or keystroke, so without it each
 * step would be a snapshot and the diff only ever the last step.
 */
export const editBurstGapMs = 30 * 60 * 1000

/** Every number of the attributes a diff or a chart speaks of: the overall, a group, a detail. */
export type AttributeKey = 'overall' | AttributeGroup | AttributeName

const groupOfDetail = new Map<AttributeName, AttributeGroup>(
  AttributeGroup.options.flatMap((group) =>
    attributesIn(group).map((detail): [AttributeName, AttributeGroup] => [detail.name, group]),
  ),
)

function isGroup(key: AttributeKey): key is AttributeGroup {
  return AttributeGroup.safeParse(key).success
}

/** One number of the attributes, read at a position for the overall. `null` when unknown. */
export function scoreAt(
  attributes: Attributes,
  key: AttributeKey,
  position: Position | undefined,
): SkillScore | null {
  if (key === 'overall') return overallOf(attributes, position)
  if (isGroup(key)) return groupValue(attributes, key)
  const group = groupOfDetail.get(key)
  return group === undefined ? null : detailValue(attributes, group, key)
}

/** The keys a position is rated on, in display order: overall, then each group and its details. */
export function attributeKeysFor(position: Position | undefined): readonly AttributeKey[] {
  return [
    'overall',
    ...groupsFor(position).flatMap((group) => [
      group,
      ...attributesIn(group).map((detail) => detail.name),
    ]),
  ]
}

/** How one number moved from a snapshot to the next. `delta` may be 0: saved again unchanged. */
export type ScoreDiff = { from: SkillScore; to: SkillScore; delta: number }

/**
 * Every number known on both sides, by key. A number unknown before (a first
 * rating) or after has no diff: unknown is not zero.
 */
export type AttributeDiff = ReadonlyMap<AttributeKey, ScoreDiff>

export function diffAttributes(
  before: Attributes,
  after: Attributes,
  position: Position | undefined,
): AttributeDiff {
  const diff = new Map<AttributeKey, ScoreDiff>()
  for (const key of attributeKeysFor(position)) {
    const from = scoreAt(before, key, position)
    const to = scoreAt(after, key, position)
    if (from === null || to === null) continue
    diff.set(key, { from, to, delta: to - from })
  }
  return diff
}

/** Whether any number moved. A save that changed nothing is still a snapshot, with this false. */
export function hasMoved(diff: AttributeDiff): boolean {
  for (const { delta } of diff.values()) if (delta !== 0) return true
  return false
}

/** A player's attributes as saved at one date. */
export type AttributeSnapshot = {
  /** The batch's id, or for live edits the id of their first line. */
  key: string
  playerId: PlayerId
  membershipId: MembershipId
  attributes: Attributes
  /** What the diff is against: the snapshot before, or the rating the log started from. `null`: none. */
  previous: Attributes | null
  /** When it was saved: the last edit of a burst. */
  at: Instant
  /** Who saved it; several when organizers edited live together. */
  by: readonly PlayerId[]
  /** Set when it was saved on purpose; a burst of live edits has none. */
  batchId: AttributeBatchId | undefined
}

/** A player's history: what they were rated before the log began, and every snapshot since, oldest first. */
export type AttributeHistory = {
  /** The rating given when they were added, before any edit; `null` when there was none. */
  initial: Attributes | null
  snapshots: readonly AttributeSnapshot[]
}

function isEmpty(attributes: Attributes): boolean {
  return Object.values(attributes).every((value) => value === undefined)
}

function byTime(a: AttributeChange, b: AttributeChange): number {
  return a.at.localeCompare(b.at) || a.id.localeCompare(b.id)
}

/**
 * One player's log as snapshots. Lines of one batch are one snapshot; live
 * edits with no batch are one snapshot per burst (`editBurstGapMs`), and a
 * save in between ends a burst.
 */
export function historyOf(changes: readonly AttributeChange[]): AttributeHistory {
  const sorted = [...changes].sort(byTime)
  const groups: AttributeChange[][] = []
  let last: AttributeChange | undefined
  for (const change of sorted) {
    const current = groups.at(-1)
    const joins =
      current !== undefined &&
      last !== undefined &&
      (change.batchId === undefined
        ? last.batchId === undefined && Date.parse(change.at) - Date.parse(last.at) < editBurstGapMs
        : change.batchId === last.batchId)
    if (joins) current.push(change)
    else groups.push([change])
    last = change
  }
  const first = sorted[0]
  const initial = first === undefined || isEmpty(first.before) ? null : first.before
  let previous = initial
  const snapshots: AttributeSnapshot[] = []
  for (const group of groups) {
    const head = group[0]
    const tail = group.at(-1)
    if (!head || !tail) continue
    snapshots.push({
      key: head.batchId ?? head.id,
      playerId: tail.playerId,
      membershipId: tail.membershipId,
      attributes: tail.after,
      previous,
      at: tail.at,
      by: [...new Set(group.map((change) => change.by))],
      batchId: head.batchId,
    })
    previous = tail.after
  }
  return { initial, snapshots }
}

/** A snapshot against the one before it, at a position. Empty for a first rating. */
export function snapshotDiff(
  snapshot: AttributeSnapshot,
  position: Position | undefined,
): AttributeDiff {
  return snapshot.previous === null
    ? new Map()
    : diffAttributes(snapshot.previous, snapshot.attributes, position)
}

/** A log split by player, each player's lines in the order they came. */
export function changesByPlayer(
  changes: readonly AttributeChange[],
): Map<PlayerId, AttributeChange[]> {
  const byPlayer = new Map<PlayerId, AttributeChange[]>()
  for (const change of changes) {
    const list = byPlayer.get(change.playerId)
    if (list) list.push(change)
    else byPlayer.set(change.playerId, [change])
  }
  return byPlayer
}

/** The last time a player's overall moved: from what, to what, and when. */
export type OverallChange = {
  from: SkillScore
  to: SkillScore
  /** `to - from`; never 0, since a change that went nowhere is not one. */
  delta: number
  /** When the snapshot that made it was saved. */
  at: Instant
}

/**
 * How the overall moved in the player's last snapshot, against the one
 * before. Both are read at the player's current position, so moving them to
 * another position is not a rise or a fall. A last save that left the
 * overall where it was shows no move: an older one is not dug up, since the
 * diff is always against the previous snapshot. `null` when it did not move,
 * or for a first rating (unknown is not zero).
 */
export function lastOverallChange(
  changes: readonly AttributeChange[],
  position: Position | undefined,
): OverallChange | null {
  const last = historyOf(changes).snapshots.at(-1)
  if (!last?.previous) return null
  const from = overallOf(last.previous, position)
  const to = overallOf(last.attributes, position)
  if (from === null || to === null || from === to) return null
  return { from, to, delta: to - from, at: last.at }
}

/**
 * The last change of everyone in a log, by player. `positionOf` says where
 * each one plays now; a player it does not know is left out.
 */
export function lastOverallChanges(
  changes: readonly AttributeChange[],
  positionOf: (playerId: PlayerId) => Position | undefined,
): Map<PlayerId, OverallChange> {
  const result = new Map<PlayerId, OverallChange>()
  for (const [playerId, list] of changesByPlayer(changes)) {
    const position = positionOf(playerId)
    if (position === undefined) continue
    const change = lastOverallChange(list, position)
    if (change) result.set(playerId, change)
  }
  return result
}

/**
 * Everyone's last snapshot against the one before, by player: what a table
 * shows beside each number. Players with only a first rating are left out.
 */
export function lastDiffs(
  changes: readonly AttributeChange[],
  positionOf: (playerId: PlayerId) => Position | undefined,
): Map<PlayerId, AttributeDiff> {
  const result = new Map<PlayerId, AttributeDiff>()
  for (const [playerId, list] of changesByPlayer(changes)) {
    const position = positionOf(playerId)
    const last = historyOf(list).snapshots.at(-1)
    if (position === undefined || !last?.previous) continue
    result.set(playerId, snapshotDiff(last, position))
  }
  return result
}

/** One point of a number's evolution: its value from that date until the next point. */
export type TimelinePoint = { at: Instant; value: SkillScore }

/**
 * One number over a player's snapshots, oldest first: what a chart draws.
 * The rating they were added with is placed at `start` (when they joined),
 * when known. Snapshots that do not know the number are skipped.
 */
export function attributeTimeline(
  history: AttributeHistory,
  key: AttributeKey,
  position: Position | undefined,
  start?: string,
): TimelinePoint[] {
  const points: TimelinePoint[] = []
  const since = Instant.safeParse(start)
  if (history.initial && since.success) {
    const first = history.snapshots[0]
    const value = scoreAt(history.initial, key, position)
    if (value !== null && (first === undefined || since.data < first.at)) {
      points.push({ at: since.data, value })
    }
  }
  for (const snapshot of history.snapshots) {
    const value = scoreAt(snapshot.attributes, key, position)
    if (value !== null) points.push({ at: snapshot.at, value })
  }
  return points
}
