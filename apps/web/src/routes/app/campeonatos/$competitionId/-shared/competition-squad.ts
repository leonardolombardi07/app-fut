import {
  displayName,
  neutralScore,
  teamRoster,
  type Competition,
  type PlayerId,
} from '@repo/domain'
import { useMemo } from 'react'
import { coreSubject, cupSubject, usePlayers } from '@/lib/data'
import { type Squad, type SquadPlayer } from '../../../-shared/use-squad'

/**
 * Each team's roster. Skill is not read here, so nothing about the group is
 * computed: what a championship with no group, or the data assistant, reads.
 */
export function useCompetitionSquad(competition: Competition): Squad {
  const players = usePlayers([
    cupSubject(competition.id),
    ...(competition.groupId === undefined ? [] : [coreSubject(competition.groupId)]),
  ])
  return useMemo(() => {
    const byId = new Map<PlayerId, SquadPlayer>()
    for (const player of players.values()) {
      byId.set(player.id, {
        id: player.id,
        position: player.position,
        /* Lineups seat people where they play: the other positions count (seating.ts). */
        otherPositions: player.otherPositions,
        rating: neutralScore,
        player,
        name: displayName(player),
        score: null,
        attributes: {},
        available: true,
      })
    }
    const ids = [...new Set(competition.teams.flatMap(teamRoster))]
    const pool = ids.flatMap((id) => byId.get(id) ?? [])
    return { byId, pool, poolIds: pool.map((person) => person.id) }
  }, [players, competition.teams])
}
