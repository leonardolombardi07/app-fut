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
import { useMemberships, usePlayers, type GroupInsights } from '@/lib/data'
import { shownScore } from './skill/score-chip'

/** One person as the team tools need them. */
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
  /** Anyone who may appear in a lineup, including who left or never confirmed. */
  byId: ReadonlyMap<PlayerId, SquadPlayer>
  /** Who can play now, in the order they confirmed: the last ones wait first. */
  pool: readonly SquadPlayer[]
  poolIds: readonly PlayerId[]
}

const unrated: Attributes = {}

export function useSquad(session: Session, roster: Roster, insights: GroupInsights): Squad {
  const players = usePlayers()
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

/**
 * Everyone in a group as the team tools need them, all available: the pool a
 * championship's teams are made from.
 */
export function useGroupSquad(groupId: GroupId, insights: GroupInsights): Squad {
  const players = usePlayers()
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
