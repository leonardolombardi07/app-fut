import {
  sameDraftContext,
  type TeamDraftContext,
  groupPlay,
  playOn,
  rotationRulesOf,
  sessionPlay,
  type CompetitionId,
  type GroupId,
  type InviteId,
  type MatchId,
  type Play,
  type Player,
  type PlayerId,
  type RotationRules,
  type Session,
  type SessionId,
  type VenueId,
} from '@repo/domain'
import { and, eq, inArray, useLiveQuery } from '@tanstack/react-db'
import { useMemo } from 'react'
import { collections } from './collections'
import { useReady } from './ready'

/*
 * Each hook is one narrow live query: it re-renders its caller only
 * when rows it selected change. Joins and projections are done by the caller
 * with the pure functions from @repo/domain.
 */

export function usePlayers(): Map<PlayerId, Player> {
  useReady('players')
  const { data } = useLiveQuery((q) => q.from({ row: collections().players }))
  return useMemo(() => new Map(data.map((player) => [player.id, player])), [data])
}

export function usePlayer(playerId: PlayerId) {
  useReady('players')
  return useLiveQuery((q) =>
    q
      .from({ row: collections().players })
      .where(({ row }) => eq(row.id, playerId))
      .findOne(),
  ).data
}

export function useVenues() {
  useReady('venues')
  return useLiveQuery((q) => q.from({ row: collections().venues })).data
}

export function useVenue(venueId: VenueId) {
  useReady('venues')
  return useLiveQuery((q) =>
    q
      .from({ row: collections().venues })
      .where(({ row }) => eq(row.id, venueId))
      .findOne(),
  ).data
}

export function useVenueChanges(venueId: VenueId) {
  useReady('venueChanges')
  return useLiveQuery((q) =>
    q
      .from({ row: collections().venueChanges })
      .where(({ row }) => eq(row.venueId, venueId))
      .orderBy(({ row }) => row.at, 'desc'),
  ).data
}

export function useClubs() {
  useReady('clubs')
  return useLiveQuery((q) => q.from({ row: collections().clubs })).data
}

/** Every booking of a venue, whatever became of it: callers pick with `holdsCourt`. */
export function useBookings(venueId: VenueId) {
  useReady('bookings')
  return useLiveQuery((q) =>
    q.from({ row: collections().bookings }).where(({ row }) => eq(row.venueId, venueId)),
  ).data
}

/** A venue's own photos and videos, taken-down ones included: callers use `shownVenueMedia`. */
export function useVenueMedia(venueId: VenueId) {
  useReady('venueMedia')
  return useLiveQuery((q) =>
    q.from({ row: collections().venueMedia }).where(({ row }) => eq(row.venueId, venueId)),
  ).data
}

export function useGroups() {
  useReady('groups')
  return useLiveQuery((q) => q.from({ row: collections().groups })).data
}

export function useGroup(groupId: GroupId) {
  useReady('groups')
  return useLiveQuery((q) =>
    q
      .from({ row: collections().groups })
      .where(({ row }) => eq(row.id, groupId))
      .findOne(),
  ).data
}

export function useMemberships(groupId: GroupId) {
  useReady('memberships')
  return useLiveQuery((q) =>
    q.from({ row: collections().memberships }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

export function useMembershipsOf(playerId: PlayerId) {
  useReady('memberships')
  return useLiveQuery((q) =>
    q.from({ row: collections().memberships }).where(({ row }) => eq(row.playerId, playerId)),
  ).data
}

export function useInvite(inviteId: InviteId) {
  useReady('invites')
  return useLiveQuery((q) =>
    q
      .from({ row: collections().invites })
      .where(({ row }) => eq(row.id, inviteId))
      .findOne(),
  ).data
}

export function useInvites(groupId: GroupId) {
  useReady('invites')
  return useLiveQuery((q) =>
    q.from({ row: collections().invites }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

export function useSessions(groupId: GroupId) {
  useReady('sessions')
  return useLiveQuery((q) =>
    q.from({ row: collections().sessions }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

export function useAllSessions() {
  useReady('sessions')
  return useLiveQuery((q) => q.from({ row: collections().sessions })).data
}

export function useSession(sessionId: SessionId) {
  useReady('sessions')
  return useLiveQuery((q) =>
    q
      .from({ row: collections().sessions })
      .where(({ row }) => eq(row.id, sessionId))
      .findOne(),
  ).data
}

export function useAttendances(sessionId: SessionId) {
  useReady('attendances')
  return useLiveQuery((q) =>
    q.from({ row: collections().attendances }).where(({ row }) => eq(row.sessionId, sessionId)),
  ).data
}

export function useAttendancesOfSessions(sessionIds: SessionId[]) {
  useReady('attendances')
  return useLiveQuery((q) =>
    q
      .from({ row: collections().attendances })
      .where(({ row }) => inArray(row.sessionId, sessionIds)),
  ).data
}

export function useAttendancesOf(playerId: PlayerId) {
  useReady('attendances')
  return useLiveQuery((q) =>
    q.from({ row: collections().attendances }).where(({ row }) => eq(row.playerId, playerId)),
  ).data
}

export function useSessionTeams(sessionId: SessionId) {
  useReady('teams')
  return useLiveQuery((q) =>
    q.from({ row: collections().teams }).where(({ row }) => eq(row.sessionId, sessionId)),
  ).data
}

/** `undefined`: nothing was said, so the next match is the proposal. */
export function useNextMatch(sessionId: SessionId) {
  useReady('nextMatches')
  return useLiveQuery((q) =>
    q.from({ row: collections().nextMatches }).where(({ row }) => eq(row.sessionId, sessionId)),
  ).data[0]
}

/**
 * Only who may edit the teams is shown them (design/day-teams.md 7.4). Drafts
 * are few, so the context is matched here rather than in the query; the
 * caller keeps `context` stable (the compiler memoizes its literal).
 */
export function useTeamDrafts(context: TeamDraftContext) {
  useReady('teamDrafts')
  const rows = useLiveQuery((q) => q.from({ row: collections().teamDrafts })).data
  return useMemo(
    () =>
      rows
        .filter((draft) => sameDraftContext(draft.context, context))
        .sort((a, b) => a.number - b.number || a.id.localeCompare(b.id)),
    [rows, context],
  )
}

/** Takes the session the screen already read, so a change to the day's rules shows at once. */
export function useRotationRules(session: Pick<Session, 'groupId' | 'rotation'>): RotationRules {
  useReady('groups')
  const group = useLiveQuery((q) =>
    q
      .from({ row: collections().groups })
      .where(({ row }) => eq(row.id, session.groupId))
      .findOne(),
  ).data
  const { rotation } = session
  return useMemo(() => rotationRulesOf({ rotation }, group), [rotation, group])
}

/**
 * What a group usually plays, format and team size: what the court of its
 * main usual day says, since a group has neither of its own (`groupPlay`).
 * A group that is not known gets the fallback.
 */
export function useGroupPlay(groupId: GroupId): Play {
  useReady('groups', 'venues')
  const group = useLiveQuery((q) =>
    q
      .from({ row: collections().groups })
      .where(({ row }) => eq(row.id, groupId))
      .findOne(),
  ).data
  const venues = useLiveQuery((q) => q.from({ row: collections().venues })).data
  const slots = group?.slots
  return useMemo(
    () => (slots === undefined ? playOn(undefined) : groupPlay({ slots }, venues)),
    [slots, venues],
  )
}

export function useSessionPlay(
  session: Pick<Session, 'groupId' | 'venueId' | 'courtId' | 'playersPerTeam'>,
): Play {
  useReady('groups', 'venues')
  const group = useLiveQuery((q) =>
    q
      .from({ row: collections().groups })
      .where(({ row }) => eq(row.id, session.groupId))
      .findOne(),
  ).data
  const venues = useLiveQuery((q) => q.from({ row: collections().venues })).data
  const { venueId, courtId, playersPerTeam } = session
  return useMemo(
    () => sessionPlay({ venueId, courtId, playersPerTeam }, group, venues),
    [venueId, courtId, playersPerTeam, group, venues],
  )
}

export function useTallies(sessionIds: SessionId[]) {
  useReady('tallies')
  return useLiveQuery((q) =>
    q.from({ row: collections().tallies }).where(({ row }) => inArray(row.sessionId, sessionIds)),
  ).data
}

/** Who to keep together or apart. For organizers: gate the caller on `ties.view`. */
export function useTies(groupId: GroupId) {
  useReady('ties')
  return useLiveQuery((q) =>
    q.from({ row: collections().ties }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

/** All matches. Callers filter by context, which is a nested union the query builder cannot index. */
export function useMatches() {
  useReady('matches')
  return useLiveQuery((q) => q.from({ row: collections().matches })).data
}

export function useMatchEvents(matchIds: MatchId[]) {
  useReady('matchEvents')
  return useLiveQuery((q) =>
    q.from({ row: collections().matchEvents }).where(({ row }) => inArray(row.matchId, matchIds)),
  ).data
}

export function useLedger(groupId: GroupId) {
  useReady('ledger')
  return useLiveQuery((q) =>
    q.from({ row: collections().ledger }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

export function usePools(groupId: GroupId) {
  useReady('pools')
  return useLiveQuery((q) =>
    q.from({ row: collections().pools }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

export function useCompetitions() {
  useReady('competitions')
  return useLiveQuery((q) => q.from({ row: collections().competitions })).data
}

export function useGroupCompetitions(groupId: GroupId) {
  useReady('competitions')
  return useLiveQuery((q) =>
    q.from({ row: collections().competitions }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

export function useCompetition(competitionId: CompetitionId) {
  useReady('competitions')
  return useLiveQuery((q) =>
    q
      .from({ row: collections().competitions })
      .where(({ row }) => eq(row.id, competitionId))
      .findOne(),
  ).data
}

/** Either may be absent, and an open championship has no group. */
export function useGroupIdBehind(
  sessionId: SessionId | undefined,
  competitionId: CompetitionId | undefined,
): GroupId | undefined {
  useReady('sessions', 'competitions')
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
  useReady('rulings')
  return useLiveQuery((q) =>
    q.from({ row: collections().rulings }).where(({ row }) => eq(row.competitionId, competitionId)),
  ).data
}

export function useRulingsIn(competitionIds: CompetitionId[]) {
  useReady('rulings')
  return useLiveQuery((q) =>
    q
      .from({ row: collections().rulings })
      .where(({ row }) => inArray(row.competitionId, competitionIds)),
  ).data
}

export function useCompetitionLog(competitionId: CompetitionId) {
  useReady('competitionLog')
  return useLiveQuery((q) =>
    q
      .from({ row: collections().competitionLog })
      .where(({ row }) => eq(row.competitionId, competitionId))
      .orderBy(({ row }) => row.at, 'asc'),
  ).data
}

export function useNoticesSeen(competitionId: CompetitionId, playerId: PlayerId) {
  useReady('noticesSeen')
  return useLiveQuery((q) =>
    q
      .from({ row: collections().noticesSeen })
      .where(({ row }) => and(eq(row.competitionId, competitionId), eq(row.playerId, playerId))),
  ).data.at(0)
}

export function useSeriesList() {
  useReady('series')
  return useLiveQuery((q) => q.from({ row: collections().series })).data
}

export function useGroupSeries(groupId: GroupId) {
  useReady('series')
  return useLiveQuery((q) =>
    q.from({ row: collections().series }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

export function usePolls(sessionId: SessionId) {
  useReady('polls')
  return useLiveQuery((q) =>
    q.from({ row: collections().polls }).where(({ row }) => eq(row.sessionId, sessionId)),
  ).data
}

export function usePollsOfSessions(sessionIds: SessionId[]) {
  useReady('polls')
  return useLiveQuery((q) =>
    q.from({ row: collections().polls }).where(({ row }) => inArray(row.sessionId, sessionIds)),
  ).data
}

export function useVouches() {
  useReady('vouches')
  return useLiveQuery((q) => q.from({ row: collections().vouches })).data
}

export function useOpenCalls() {
  useReady('openCalls')
  return useLiveQuery((q) => q.from({ row: collections().openCalls })).data
}

/**
 * Withdrawn ones included. Read them through `reviewSummary`, `reviewTrend`
 * and `reviewAccess`: who reviewed is for `reviews.view` only.
 */
export function usePlayerReviews(groupId: GroupId, playerId: PlayerId) {
  useReady('reviews')
  return useLiveQuery((q) =>
    q
      .from({ row: collections().reviews })
      .where(({ row }) => and(eq(row.groupId, groupId), eq(row.playerId, playerId))),
  ).data
}

/** Withdrawn ones included. */
export function useMyReviews(groupId: GroupId, reviewerId: PlayerId) {
  useReady('reviews')
  return useLiveQuery((q) =>
    q
      .from({ row: collections().reviews })
      .where(({ row }) => and(eq(row.groupId, groupId), eq(row.reviewerId, reviewerId))),
  ).data
}

export function useAttributeChanges(groupId: GroupId) {
  useReady('attributeChanges')
  return useLiveQuery((q) =>
    q.from({ row: collections().attributeChanges }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

export function useOverrides(groupId: GroupId) {
  useReady('overrides')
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
  useReady('sessions', 'competitions', 'matches')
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
