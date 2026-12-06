import {
  codeIn,
  findPeople,
  invitationBlock,
  type Group,
  type GroupId,
  type GroupInvitation,
  type PersonCard,
  type PlayerCode,
  type PlayerId,
} from '@repo/domain'
import { and, eq, useLiveQuery } from '@tanstack/react-db'
import { useMemo } from 'react'
import { useNow } from './clock'
import { collections } from './collections'
import { useViewer } from './persona'
import { useGroups, usePlayers } from './queries'
import { useReady } from './ready'

/*
 * People already in the app, for bringing one into a group (C12.42). The mock
 * sends every player and membership to everyone, so the search runs here over
 * raw rows with the domain's own rule (`findPeople`); the real API runs it and
 * returns the cards alone (architecture.md, "What the mock fakes").
 */

/** Someone found, with what the screen says of them. */
export type FoundPerson = PersonCard & {
  /** The groups the viewer shares with them, to recognise them by. */
  groups: Group[]
  /** Why they cannot be invited now, if they cannot. */
  block: 'pending' | 'declined' | undefined
  /** The code they were found by, to send with the command. */
  code: PlayerCode | undefined
}

/** Who the viewer may bring into a group, by the name or code typed. Empty until two letters. */
export function usePeopleSearch(groupId: GroupId, query: string): FoundPerson[] {
  useReady('players', 'memberships', 'groups', 'groupInvitations')
  const viewer = useViewer()
  const players = usePlayers()
  const groups = useGroups()
  const now = useNow()
  const memberships = useLiveQuery((q) => q.from({ row: collections().memberships })).data
  const invitations = useLiveQuery((q) =>
    q.from({ row: collections().groupInvitations }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
  return useMemo(() => {
    const cards = findPeople({
      query,
      viewerId: viewer.playerId,
      groupId,
      players: players.values(),
      memberships,
    })
    if (cards.length === 0) return []
    const byId = new Map(groups.map((group) => [group.id, group]))
    const code = codeIn(query)
    return cards.map((card) => ({
      ...card,
      groups: card.groupsInCommon.flatMap((id) => {
        const group = byId.get(id)
        return group ? [group] : []
      }),
      block:
        card.account === 'claimed'
          ? invitationBlock(invitations, { groupId, playerId: card.playerId }, now)
          : undefined,
      code: card.reach === 'code' ? code : undefined,
    }))
  }, [query, viewer.playerId, groupId, players, memberships, groups, invitations, now])
}

/** A group's invitations still waiting for an answer, oldest first. */
export function useGroupInvitations(groupId: GroupId): GroupInvitation[] {
  useReady('groupInvitations')
  return useLiveQuery((q) =>
    q
      .from({ row: collections().groupInvitations })
      .where(({ row }) => and(eq(row.groupId, groupId), eq(row.status, 'pending')))
      .orderBy(({ row }) => row.invitedAt, 'asc'),
  ).data
}

/** The invitations one person has not answered yet, newest first. */
export function useMyInvitations(playerId: PlayerId): GroupInvitation[] {
  useReady('groupInvitations')
  return useLiveQuery((q) =>
    q
      .from({ row: collections().groupInvitations })
      .where(({ row }) => and(eq(row.playerId, playerId), eq(row.status, 'pending')))
      .orderBy(({ row }) => row.invitedAt, 'desc'),
  ).data
}
