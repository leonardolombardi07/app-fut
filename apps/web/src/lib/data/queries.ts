import {
  type CompetitionId,
  type GroupId,
  type InviteId,
  type MatchId,
  type Player,
  type PlayerId,
  type SessionId,
  type VenueId,
} from '@repo/domain'
import { and, eq, inArray, useLiveQuery } from '@tanstack/react-db'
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

export function useVenue(venueId: VenueId) {
  return useLiveQuery((q) =>
    q
      .from({ row: collections().venues })
      .where(({ row }) => eq(row.id, venueId))
      .findOne(),
  ).data
}

/** Who changed a shared venue, newest first. */
export function useVenueChanges(venueId: VenueId) {
  return useLiveQuery((q) =>
    q
      .from({ row: collections().venueChanges })
      .where(({ row }) => eq(row.venueId, venueId))
      .orderBy(({ row }) => row.at, 'desc'),
  ).data
}

export function useClubs() {
  return useLiveQuery((q) => q.from({ row: collections().clubs })).data
}

/** Every booking of a venue, whatever became of it: callers pick with `holdsCourt`. */
export function useBookings(venueId: VenueId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().bookings }).where(({ row }) => eq(row.venueId, venueId)),
  ).data
}

/** A venue's own photos and videos, taken-down ones included: callers use `shownVenueMedia`. */
export function useVenueMedia(venueId: VenueId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().venueMedia }).where(({ row }) => eq(row.venueId, venueId)),
  ).data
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

/** One person's answers everywhere: the peladas they were on the list of, in any group. */
export function useAttendancesOf(playerId: PlayerId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().attendances }).where(({ row }) => eq(row.playerId, playerId)),
  ).data
}

export function useSessionTeams(sessionId: SessionId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().teams }).where(({ row }) => eq(row.sessionId, sessionId)),
  ).data
}

export function useTallies(sessionIds: SessionId[]) {
  return useLiveQuery((q) =>
    q.from({ row: collections().tallies }).where(({ row }) => inArray(row.sessionId, sessionIds)),
  ).data
}

/** Who to keep together or apart. For organizers: gate the caller on `ties.view`. */
export function useTies(groupId: GroupId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().ties }).where(({ row }) => eq(row.groupId, groupId)),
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

/** The group's rateios: people who share expenses apart from the pot. */
export function usePools(groupId: GroupId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().pools }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

export function useCompetitions() {
  return useLiveQuery((q) => q.from({ row: collections().competitions })).data
}

/** The championships one group runs. */
export function useGroupCompetitions(groupId: GroupId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().competitions }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

export function useCompetition(competitionId: CompetitionId) {
  return useLiveQuery((q) =>
    q
      .from({ row: collections().competitions })
      .where(({ row }) => eq(row.id, competitionId))
      .findOne(),
  ).data
}

/**
 * The group behind an open pelada or championship, for the shell, which knows
 * only the ids in the address. Either may be absent, and an open championship
 * has no group.
 */
export function useGroupIdBehind(
  sessionId: SessionId | undefined,
  competitionId: CompetitionId | undefined,
): GroupId | undefined {
  const sessionIds = useMemo(() => (sessionId === undefined ? [] : [sessionId]), [sessionId])
  const competitionIds = useMemo(
    () => (competitionId === undefined ? [] : [competitionId]),
    [competitionId],
  )
  const sessions = useLiveQuery((q) =>
    q.from({ row: collections().sessions }).where(({ row }) => inArray(row.id, sessionIds)),
  ).data
  const competitions = useLiveQuery((q) =>
    q.from({ row: collections().competitions }).where(({ row }) => inArray(row.id, competitionIds)),
  ).data
  return sessions[0]?.groupId ?? competitions[0]?.groupId
}

export function useRulings(competitionId: CompetitionId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().rulings }).where(({ row }) => eq(row.competitionId, competitionId)),
  ).data
}

/** The rulings of several championships, e.g. the divisions of a season. */
export function useRulingsIn(competitionIds: CompetitionId[]) {
  return useLiveQuery((q) =>
    q
      .from({ row: collections().rulings })
      .where(({ row }) => inArray(row.competitionId, competitionIds)),
  ).data
}

/** A championship's history, oldest first. */
export function useCompetitionLog(competitionId: CompetitionId) {
  return useLiveQuery((q) =>
    q
      .from({ row: collections().competitionLog })
      .where(({ row }) => eq(row.competitionId, competitionId))
      .orderBy(({ row }) => row.at, 'asc'),
  ).data
}

/** When the viewer last read a championship's notices. */
export function useNoticesSeen(competitionId: CompetitionId, playerId: PlayerId) {
  return useLiveQuery((q) =>
    q
      .from({ row: collections().noticesSeen })
      .where(({ row }) => and(eq(row.competitionId, competitionId), eq(row.playerId, playerId))),
  ).data.at(0)
}

export function useSeriesList() {
  return useLiveQuery((q) => q.from({ row: collections().series })).data
}

/** The seasons-and-divisions leagues one group runs. */
export function useGroupSeries(groupId: GroupId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().series }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

export function usePolls(sessionId: SessionId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().polls }).where(({ row }) => eq(row.sessionId, sessionId)),
  ).data
}

/** The polls of many sessions at once, e.g. a list of days with their winners. */
export function usePollsOfSessions(sessionIds: SessionId[]) {
  return useLiveQuery((q) =>
    q.from({ row: collections().polls }).where(({ row }) => inArray(row.sessionId, sessionIds)),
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

/** The log of a group's attribute edits: where the overall's rises and falls come from. */
export function useAttributeChanges(groupId: GroupId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().attributeChanges }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

/** The log of people an admin let in although the entry policy said no. */
export function useOverrides(groupId: GroupId) {
  return useLiveQuery((q) =>
    q.from({ row: collections().overrides }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

/**
 * What the group's home and the rail's Peladas and Campeonatos cards read:
 * one source, so the two never load or derive the list differently. `ready`
 * is false until all three reads have arrived, and both then show the same
 * skeleton instead of mistaking "not yet" for "none".
 */
export function useRecentSource(groupId: GroupId) {
  const sessions = useLiveQuery((q) =>
    q.from({ row: collections().sessions }).where(({ row }) => eq(row.groupId, groupId)),
  )
  const competitions = useLiveQuery((q) =>
    q.from({ row: collections().competitions }).where(({ row }) => eq(row.groupId, groupId)),
  )
  const matches = useLiveQuery((q) => q.from({ row: collections().matches }))
  const ready = sessions.isReady && competitions.isReady && matches.isReady
  return useMemo(
    () => ({
      ready,
      sessions: sessions.data,
      competitions: competitions.data,
      matches: matches.data,
    }),
    [ready, sessions.data, competitions.data, matches.data],
  )
}
