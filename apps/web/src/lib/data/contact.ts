import {
  contactRelation,
  visibleContact,
  type ContactLink,
  type GroupId,
  type PlayerId,
} from '@repo/domain'
import { inArray, useLiveQuery } from '@tanstack/react-db'
import { useMemo } from 'react'
import { collections } from './collections'
import { useReady } from './ready'
import { useViewer } from './persona'
import { useAllSessions, usePlayers } from './queries'

/*
 * How the viewer may reach each of a few people: only the channels whose
 * audience reaches them. The mock sends everyone's contact to every client
 * and this filter is the screen's; the real API must apply the same rule
 * (architecture.md 10 "What the mock fakes").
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

  return useMemo(() => {
    /* Only a booking still ahead (or being played) counts: a past one does not open contact forever. */
    const groupOfSession = new Map(
      sessions
        .filter((session) => session.status === 'scheduled' || session.status === 'live')
        .map((session) => [session.id, session.groupId]),
    )
    const groups = new Map<PlayerId, Set<GroupId>>()
    const booked = new Map<PlayerId, Set<GroupId>>()
    function add(map: Map<PlayerId, Set<GroupId>>, playerId: PlayerId, groupId: GroupId) {
      const set = map.get(playerId) ?? new Set<GroupId>()
      set.add(groupId)
      map.set(playerId, set)
    }
    for (const row of memberships) add(groups, row.playerId, row.groupId)
    for (const row of attendances) {
      const groupId = groupOfSession.get(row.sessionId)
      if (row.booked !== undefined && row.answer === 'in' && groupId !== undefined) {
        add(booked, row.playerId, groupId)
      }
    }
    const none = new Set<GroupId>()
    const links = new Map<PlayerId, ContactLink[]>()
    for (const id of ids) {
      const player = players.get(id)
      if (!player) continue
      const relation = contactRelation({
        viewerId,
        playerId: id,
        groupsOf: (playerId) => groups.get(playerId) ?? none,
        bookedWith: (playerId) => booked.get(playerId) ?? none,
      })
      links.set(id, visibleContact(player, relation))
    }
    return links
  }, [ids, memberships, attendances, sessions, players, viewerId])
}
