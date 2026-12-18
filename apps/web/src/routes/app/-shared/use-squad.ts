import {
  displayName,
  neutralScore,
  type Attributes,
  type GroupId,
  type BalancerPlayer,
  type Player,
  type PlayerId,
  type Roster,
  type Session,
  type SkillScore,
} from '@repo/domain'
import { useMemo } from 'react'
import { coreSubject, daySubject, useMemberships, usePlayers, type GroupForm } from '@/lib/data'
import { shownScore } from './skill/score-chip'

export type SquadPlayer = BalancerPlayer & {
  player: Player
  name: string
  /** `null` when nothing is known. `rating` then holds the neutral stand-in. */
  score: SkillScore | null
  attributes: Attributes
  /** Confirmed and not marked absent. */
  available: boolean
}

export type Squad = {
  /** Including who left or never confirmed: they may appear in a lineup. */
  byId: ReadonlyMap<PlayerId, SquadPlayer>
  /** In the order they confirmed: the last ones wait first. */
  pool: readonly SquadPlayer[]
  poolIds: readonly PlayerId[]
  /** Both goals of every match are kept by shared goalkeepers (`withoutKeepers`, two or more): a team needs none of its own. */
  goalKept?: true
}

const unrated: Attributes = {}

export function useSquad(
  session: Session,
  roster: Roster,
  insights: Pick<GroupForm, 'ratings'>,
): Squad {
  const players = usePlayers([daySubject(session.id), coreSubject(session.groupId)])
  const memberships = useMemberships(session.groupId)
  return useMemo(() => {
    const attributes = new Map(memberships.map((row) => [row.playerId, row.attributes]))
    const available = roster.confirmed
      .filter((attendance) => attendance.present !== false)
      .map((attendance) => attendance.playerId)
    const here = new Set(available)
    const byId = new Map<PlayerId, SquadPlayer>()
    for (const player of players.values()) {
      const rating = insights.ratings.get(player.id)
      byId.set(player.id, {
        id: player.id,
        position: player.position,
        otherPositions: player.otherPositions,
        rating: rating?.value ?? neutralScore,
        player,
        name: displayName(player),
        score: shownScore(rating),
        attributes: attributes.get(player.id) ?? unrated,
        available: here.has(player.id),
      })
    }
    const pool = available.flatMap((id) => byId.get(id) ?? [])
    return { byId, pool, poolIds: pool.map((person) => person.id) }
  }, [players, memberships, roster.confirmed, insights.ratings])
}

export function nameOf(squad: Squad, playerId: PlayerId): string {
  return squad.byId.get(playerId)?.name ?? ''
}

/** The pool a championship's teams are made from: every member available. */
export function useGroupSquad(groupId: GroupId, insights: Pick<GroupForm, 'ratings'>): Squad {
  const players = usePlayers([coreSubject(groupId)])
  const memberships = useMemberships(groupId)
  return useMemo(() => {
    const attributes = new Map(memberships.map((row) => [row.playerId, row.attributes]))
    const members = new Set(memberships.map((row) => row.playerId))
    const byId = new Map<PlayerId, SquadPlayer>()
    for (const player of players.values()) {
      const rating = insights.ratings.get(player.id)
      byId.set(player.id, {
        id: player.id,
        position: player.position,
        otherPositions: player.otherPositions,
        rating: rating?.value ?? neutralScore,
        player,
        name: displayName(player),
        score: shownScore(rating),
        attributes: attributes.get(player.id) ?? unrated,
        available: members.has(player.id),
      })
    }
    const pool = [...byId.values()]
      .filter((person) => person.available)
      .sort((a, b) => a.name.localeCompare(b.name))
    return { byId, pool, poolIds: pool.map((person) => person.id) }
  }, [players, memberships, insights.ratings])
}

/**
 * A squad whose shared goalkeepers wait for no team and are dealt to none
 * (architecture.md 18, "Shared goalkeepers"); their names stay known.
 */
export function withoutKeepers(squad: Squad, keepers: readonly PlayerId[]): Squad {
  if (keepers.length === 0) return squad
  const shared = new Set(keepers)
  const pool = squad.pool.filter((person) => !shared.has(person.id))
  const poolIds = pool.map((person) => person.id)
  /* One alone keeps one goal: the other side still needs a goalkeeper of its own. */
  return keepers.length < 2
    ? { byId: squad.byId, pool, poolIds }
    : { byId: squad.byId, pool, poolIds, goalKept: true }
}
