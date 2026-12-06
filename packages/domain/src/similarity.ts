import { attributesIn, detailValue, groupsFor, type Attributes } from './attributes'
import { type PlayerId } from './ids'
import { type Position } from './player'

/*
 * How alike two players are, read off the organizers' attributes in one group.
 * Only what both have rated is compared: unknown is never zero. Each group
 * counts the same, and inside a group each detail counts by its weight, so a
 * detailed group and a simple one compare on the same scale.
 */

/** A player to compare against: their attributes and their id, for a stable order. */
export type SimilarityCandidate = { playerId: PlayerId; attributes: Attributes }

export type Similar = {
  playerId: PlayerId
  /** 0 to 100: 100 is the same profile. */
  percent: number
  /** How many groups the comparison rests on. */
  groups: number
}

/** At least half of the position's groups must be rated by both, or the answer means little. */
function enoughGroups(position: Position | undefined): number {
  return Math.ceil(groupsFor(position).length / 2)
}

/**
 * How alike `b` is to `a`, as `a` plays. `null` when too little of both is rated.
 * Not symmetric across positions: a goalkeeper is compared on goalkeeping only.
 */
export function similarityOf(
  a: Attributes,
  b: Attributes,
  position: Position | undefined,
): { percent: number; groups: number } | null {
  let total = 0
  let groups = 0
  for (const group of groupsFor(position)) {
    if (a[group] === undefined || b[group] === undefined) continue
    let gap = 0
    for (const { name, weight } of attributesIn(group)) {
      const left = detailValue(a, group, name) ?? 0
      const right = detailValue(b, group, name) ?? 0
      gap += Math.abs(left - right) * weight
    }
    total += gap / 100
    groups += 1
  }
  if (groups < enoughGroups(position)) return null
  return { percent: Math.max(0, Math.round(100 - total / groups)), groups }
}

/** The most alike first; ties keep the id order, so the list reads the same every time. */
export function mostSimilar(
  target: SimilarityCandidate,
  position: Position | undefined,
  candidates: readonly SimilarityCandidate[],
): Similar[] {
  const found: Similar[] = []
  for (const candidate of candidates) {
    if (candidate.playerId === target.playerId) continue
    const similarity = similarityOf(target.attributes, candidate.attributes, position)
    if (similarity) found.push({ playerId: candidate.playerId, ...similarity })
  }
  return found.sort((x, y) => y.percent - x.percent || x.playerId.localeCompare(y.playerId))
}
