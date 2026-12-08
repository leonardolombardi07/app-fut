import {
  displayName,
  type GroupStats,
  type Player,
  type PlayerId,
  type PlayerStats,
} from '@repo/domain'
import { useMemo } from 'react'
import { metrics, rank, type MetricId, type Ranked } from './metrics'

/**
 * Every statistic's ranking of one scope, period and minimum, worked out the
 * first time a view asks and kept: the leaders, the opened ranking and Voce's
 * places read the same lists, so a second view computes nothing again.
 */
export type Rankings = { of: (id: MetricId) => readonly Ranked[] }

export function useRankings(
  stats: GroupStats,
  players: ReadonlyMap<PlayerId, Player>,
  minGames: number,
): Rankings {
  return useMemo(() => {
    const known = new Map<MetricId, readonly Ranked[]>()
    function nameOf(row: PlayerStats): string {
      const player = players.get(row.playerId)
      return player ? displayName(player) : ''
    }
    return {
      of(id) {
        let ranked = known.get(id)
        if (ranked === undefined) {
          ranked = rank(stats.players.values(), metrics[id], minGames, nameOf)
          known.set(id, ranked)
        }
        return ranked
      },
    }
  }, [stats, players, minGames])
}
