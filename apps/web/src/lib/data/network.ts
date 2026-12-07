import { networkCardOf, type GroupId, type NetworkCard, type PlayerId } from '@repo/domain'
import { inArray, useLiveQuery } from '@tanstack/react-db'
import { useMemo } from 'react'
import { collections } from './collections'
import { useReady } from './ready'
import { useAllSessions, usePlayers, useVouches } from './queries'

/*
 * What the network may see about people outside the viewer's groups. The mock
 * sends every row to everyone, so the card is projected here from raw rows;
 * the real API serves the card itself and never the rows behind it
 * (architecture.md 10 "What the mock fakes").
 */

/** Everyone's role in a few groups: how each group's policy sees the people asking. */
export function useMembershipsIn(groupIds: readonly GroupId[]) {
  useReady('memberships')
  const ids = useMemo(() => [...groupIds], [groupIds])
  return useLiveQuery((q) =>
    q.from({ row: collections().memberships }).where(({ row }) => inArray(row.groupId, ids)),
  ).data
}

export function useAvailabilities() {
  useReady('availabilities')
  return useLiveQuery((q) => q.from({ row: collections().availabilities })).data
}

/** One card per person asked for; a minor gets none. */
export function useNetworkCards(playerIds: readonly PlayerId[]): Map<PlayerId, NetworkCard> {
  useReady('attendances')
  const ids = useMemo(() => [...new Set(playerIds)].sort(), [playerIds])
  const attendances = useLiveQuery((q) =>
    q.from({ row: collections().attendances }).where(({ row }) => inArray(row.playerId, ids)),
  ).data
  const sessions = useAllSessions()
  const vouches = useVouches()
  const players = usePlayers()
  return useMemo(() => {
    const cards = new Map<PlayerId, NetworkCard>()
    for (const id of ids) {
      const player = players.get(id)
      if (!player) continue
      const card = networkCardOf(player, { attendances, sessions, vouches })
      if (card) cards.set(id, card)
    }
    return cards
  }, [ids, players, attendances, sessions, vouches])
}
