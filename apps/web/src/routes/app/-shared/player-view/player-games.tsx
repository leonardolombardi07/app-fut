import { playerHistory, type GroupId, type PlayerId } from '@repo/domain'
import { useMemo } from 'react'
import { type GroupInsights } from '@/lib/data'
import { MatchHistory, type MatchFilter } from '../stats/match-history'
import { type Period } from '../stats/period'
import { allSources } from '../stats/scope'
import { useStats } from '../stats/use-stats'

/** A player's numbers on their profile cover their whole history in the group. */
export const wholeHistory: Period = { kind: 'all' }

/**
 * A player's games in the group, behind the counts on their profile: the
 * same projection those counts read, so "10 jogos" lists ten games.
 */
export function PlayerGames({
  groupId,
  insights,
  playerId,
  filter,
}: {
  groupId: GroupId
  insights: GroupInsights
  playerId: PlayerId
  /** The games listed first, as the count pressed: the wins from the wins. */
  filter: MatchFilter
}) {
  const { stats, input } = useStats(groupId, insights, wholeHistory, allSources, 'players')
  const row = stats.players.get(playerId)
  const days = useMemo(() => playerHistory(input, row), [input, row])
  return <MatchHistory key={filter} days={days} initialFilter={filter} />
}
