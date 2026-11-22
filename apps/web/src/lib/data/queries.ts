import {
  type CompetitionId,
  type GroupId,
  type InviteId,
  type MatchId,
  type Player,
  type PlayerId,
  type SessionId,
} from '@repo/domain'
import { eq, inArray, useLiveQuery } from '@tanstack/react-db'
import { useMemo } from 'react'
import { collections } from './collections'

/*
 * Read side. Each hook is one narrow live query: it re-renders its caller only
 * when rows it selected change. Joins and projections are done by the caller
 * with the pure functions from @repo/domain.
 */

export function usePlayers(): Map<PlayerId, Player> {
  const { data } = useLiveQuery((q) => q.from({ row: collections().players }))
  return useMemo(() => new Map(data.map((player) => [player.id, player])), [data])
}

export function usePlayer(playerId: PlayerId) {
  return useLiveQuery((q) =>
    q
      .from({ row: collections().players })
      .where(({ row }) => eq(row.id, playerId))
      .findOne(),
  ).data
}

export function useVenues() {
  return useLiveQuery((q) => q.from({ row: collections().venues })).data
}

export function useGroups() {
  return useLiveQuery((q) => q.from({ row: collections().groups })).data
}

export function useGroup(groupId: GroupId) {
  return useLiveQuery((q) =>
    q
      .from({ row: collections().groups })
      .where(({ row }) => eq(row.id, groupId))
      .findOne(),
  ).data
}

export function useMemberships(groupId: GroupId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().memberships }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

/** Every membership of one player, across groups. */
export function useMembershipsOf(playerId: PlayerId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().memberships }).where(({ row }) => eq(row.playerId, playerId)),
  ).data
}

export function useInvite(inviteId: InviteId) {
  return useLiveQuery((q) =>
    q
      .from({ row: collections().invites })
      .where(({ row }) => eq(row.id, inviteId))
      .findOne(),
  ).data
}

export function useInvites(groupId: GroupId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().invites }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

export function useSessions(groupId: GroupId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().sessions }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

export function useAllSessions() {
  return useLiveQuery((q) => q.from({ row: collections().sessions })).data
}

export function useSession(sessionId: SessionId) {
  return useLiveQuery((q) =>
    q
      .from({ row: collections().sessions })
      .where(({ row }) => eq(row.id, sessionId))
      .findOne(),
  ).data
}

export function useAttendances(sessionId: SessionId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().attendances }).where(({ row }) => eq(row.sessionId, sessionId)),
  ).data
}

export function useAttendancesOfSessions(sessionIds: SessionId[]) {
  return useLiveQuery((q) =>
    q
      .from({ row: collections().attendances })
      .where(({ row }) => inArray(row.sessionId, sessionIds)),
  ).data
}

export function useSessionTeams(sessionId: SessionId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().teams }).where(({ row }) => eq(row.sessionId, sessionId)),
  ).data
}

export function useTeamsOfSessions(sessionIds: SessionId[]) {
  return useLiveQuery((q) =>
    q.from({ row: collections().teams }).where(({ row }) => inArray(row.sessionId, sessionIds)),
  ).data
}

/** All matches. Callers filter by context, which is a nested union the query builder cannot index. */
export function useMatches() {
  return useLiveQuery((q) => q.from({ row: collections().matches })).data
}

export function useMatchEvents(matchIds: MatchId[]) {
  return useLiveQuery((q) =>
    q.from({ row: collections().matchEvents }).where(({ row }) => inArray(row.matchId, matchIds)),
  ).data
}

export function useLedger(groupId: GroupId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().ledger }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

export function useCompetitions() {
  return useLiveQuery((q) => q.from({ row: collections().competitions })).data
}

export function useCompetition(competitionId: CompetitionId) {
  return useLiveQuery((q) =>
    q
      .from({ row: collections().competitions })
      .where(({ row }) => eq(row.id, competitionId))
      .findOne(),
  ).data
}

export function usePolls(sessionId: SessionId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().polls }).where(({ row }) => eq(row.sessionId, sessionId)),
  ).data
}

export function useVouches() {
  return useLiveQuery((q) => q.from({ row: collections().vouches })).data
}

export function useOpenCalls() {
  return useLiveQuery((q) => q.from({ row: collections().openCalls })).data
}

export function usePeerRatings(groupId: GroupId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().peerRatings }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

/** The log of people an admin let in although the entry policy said no. */
export function useOverrides(groupId: GroupId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().overrides }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}
