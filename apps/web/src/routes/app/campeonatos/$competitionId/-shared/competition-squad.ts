import {
  displayName,
  neutralScore,
  teamRoster,
  type Competition,
  type PlayerId,
} from '@repo/domain'
import { useMemo } from 'react'
import { usePlayers } from '@/lib/data'
import { type Squad, type SquadPlayer } from '../../../-shared/use-squad'

/**
 * Everyone who may be named in a game, as the line form needs them: each
 * team's roster. Skill is not read here, so nothing about the group is
 * computed: what a championship with no group, or the data assistant, reads.
 */
export function useCompetitionSquad(competition: Competition): Squad {
  const players = usePlayers()
  return useMemo(() => {
    const byId = new Map<PlayerId, SquadPlayer>()
    for (const player of players.values()) {
      byId.set(player.id, {
        id: player.id,
        position: player.position,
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
