import {
  contactLookups,
  contactRelation,
  visibleContact,
  type ContactLink,
  type PlayerId,
} from '@repo/domain'
import { inArray, useLiveQuery } from '@tanstack/react-db'
import { useMemo } from 'react'
import { collections } from './collections'
import { useToday } from './clock'
import { useReady } from './ready'
import { useViewer } from './persona'
import { useAllSessions, usePlayers } from './queries'

/*
 * The mock sends everyone's contact to every client and this filter is the
 * screen's; the real API must apply the same rule (architecture.md 10 "What
 * the mock fakes").
 */
export function useContacts(playerIds: readonly PlayerId[]): ReadonlyMap<PlayerId, ContactLink[]> {
  useReady('memberships', 'attendances')
  const viewerId = useViewer().playerId
  const ids = useMemo(() => [...new Set([viewerId, ...playerIds])].sort(), [viewerId, playerIds])
  const memberships = useLiveQuery((q) =>
    q.from({ row: collections().memberships }).where(({ row }) => inArray(row.playerId, ids)),
  ).data
  const attendances = useLiveQuery((q) =>
    q.from({ row: collections().attendances }).where(({ row }) => inArray(row.playerId, ids)),
  ).data
  const sessions = useAllSessions()
  const players = usePlayers()
  const today = useToday()

  return useMemo(() => {
    const lookups = contactLookups({ memberships, attendances, sessions })
    const links = new Map<PlayerId, ContactLink[]>()
    for (const id of ids) {
      const player = players.get(id)
      if (!player) continue
      links.set(
        id,
        visibleContact(player, contactRelation({ viewerId, playerId: id, ...lookups }), today),
      )
    }
    return links
  }, [ids, memberships, attendances, sessions, players, viewerId, today])
}
