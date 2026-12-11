import {
  computedOverall,
  groupValue,
  groupsFor,
  setGroup,
  skillScore,
  type Attributes,
  type Membership,
  type Player,
  type Position,
  type ResourceName,
  type SkillScore,
} from '@repo/domain'
import { type Db } from './db'
import { linkedPerson, shownPlayer } from './person-player'

/*
 * The stored overall ("One scale", docs/architecture.md), written once for
 * the API's row upgrade (`apps/api/src/upgrades.ts`) and the seed.
 */

/**
 * A player's position as shown: a linked Player's comes from its Person
 * unless the group gave it one (`shownPlayer`).
 */
export function shownPosition(db: Db, playerId: string): Position | undefined {
  const player = db.get('players', playerId)
  return player === undefined ? undefined : shownPlayer(player, linkedPerson(db, player)).position
}

/**
 * Attributes with their overall stored: the one they have, else what their
 * groups add up to at the player's position today, so nothing visibly
 * changes. Nobody rated: left as they are.
 */
export function withStoredOverall(
  attributes: Attributes,
  position: Position | undefined,
): Attributes {
  if (attributes.overall !== undefined) return attributes
  const overall = computedOverall(attributes, position)
  return overall === null ? attributes : { ...attributes, overall }
}

/**
 * What a write of attributes stores: what was sent, with an overall. One sent
 * is taken; else the one stored is kept (the app never takes an overall away,
 * so an input without one is a tab from before it was stored); else what the
 * groups add up to at the position. So every rated player has one stored.
 */
export function writtenAttributes(
  stored: Attributes,
  sent: Attributes,
  position: Position | undefined,
): Attributes {
  if (sent.overall !== undefined) return sent
  if (stored.overall !== undefined) return { ...sent, overall: stored.overall }
  return withStoredOverall(sent, position)
}

/**
 * Store each player's overall where their attributes are kept: on a Player
 * of P2's shape, or on a membership still of today's shape (its player's
 * position). Run twice it changes nothing: a stored overall is kept.
 * Attribute changes are history and stay as they were: a snapshot without
 * one reads as what its groups added up to then.
 */
export function storeOveralls(db: Db): readonly ResourceName[] {
  for (const row of db.rows('players')) {
    if (row.attributes === undefined) continue
    const attributes = withStoredOverall(row.attributes, shownPosition(db, row.id))
    if (attributes !== row.attributes) {
      const next: Player = { ...row, attributes }
      db.put('players', next)
    }
  }
  for (const row of db.rows('memberships')) {
    const attributes = withStoredOverall(row.attributes, shownPosition(db, row.playerId))
    if (attributes !== row.attributes) {
      const next: Membership = { ...row, attributes }
      db.put('memberships', next)
    }
  }
  return ['players', 'memberships']
}

/**
 * Groups made up from one number, for the seeds: unrated groups start at it,
 * then all move together until they add up to it at the position. The app
 * never does this since the overall is stored: its slider moves only itself.
 */
export function spreadOverall(
  attributes: Attributes,
  position: Position | undefined,
  target: SkillScore,
): Attributes {
  const groups = groupsFor(position)
  let next = attributes
  for (const group of groups) {
    if (groupValue(next, group) === null) next = setGroup(next, group, target)
  }
  for (let step = 0; step <= 100; step++) {
    const current = computedOverall(next, position) ?? target
    if (current === target) break
    const by = current < target ? 1 : -1
    for (const group of groups) {
      next = setGroup(next, group, skillScore((groupValue(next, group) ?? target) + by))
    }
  }
  return next
}
