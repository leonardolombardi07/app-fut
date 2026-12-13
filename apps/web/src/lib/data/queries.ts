import {
  type Competition,
  accountFactsOf,
  type AccountFacts,
  groupPlay,
  playOn,
  rotationRulesOf,
  sessionPlay,
  type GroupId,
  type InviteId,
  type Play,
  type Player,
  PersonId,
  PlayerId,
  type RotationRules,
  type Session,
  type SessionId,
  type VenueId,
} from '@repo/domain'
import { and, eq, inArray, or, useLiveQuery } from '@tanstack/react-db'
import { useMemo } from 'react'
import { collections } from './collections'
import { useReady } from './ready'
import { useSubject } from './subjects/ready'
import { coreSubject, useSubjectRows } from './subjects/rows'

/*
 * Read side. Each hook is one narrow live query: it re-renders its caller only
 * when rows it selected change. Joins and projections are done by the caller
 * with the pure functions from @repo/domain.
 */

export function usePlayers(): Map<PlayerId, Player> {
  useReady('players')
  const { data } = useLiveQuery((q) => q.from({ row: collections().players }))
  return useMemo(() => new Map(data.map((player) => [player.id, player])), [data])
}

/**
 * A player by id; for an account's own id with no Player of that id (someone
 * who signed up after Person and Player, in no group yet), their Person, read
 * as their profile.
 */
export function usePlayer(playerId: PlayerId): Player | undefined {
  useReady('players', 'people')
  const personId = PersonId.parse(playerId)
  const player = useLiveQuery((q) =>
    q
      .from({ row: collections().players })
      .where(({ row }) => eq(row.id, playerId))
      .findOne(),
  ).data
  const person = useLiveQuery((q) =>
    q
      .from({ row: collections().people })
      .where(({ row }) => eq(row.id, personId))
      .findOne(),
  ).data
  return useMemo(() => {
    if (player !== undefined || person === undefined) return player
    /* Read as their own Player; whether they verified who they are is `useAccountFacts`'. */
    return { ...person, id: playerId, personId }
  }, [player, person, playerId, personId])
}

/**
 * Whether someone has an account and has verified who they are: their
 * Person's (P3c), the one behind a Player or the account's own. Never a
 * Player's `account`, which nothing reads.
 */
export function useAccountFacts(playerId: PlayerId): AccountFacts {
  useReady('players', 'people')
  const player = useLiveQuery((q) =>
    q
      .from({ row: collections().players })
      .where(({ row }) => eq(row.id, playerId))
      .findOne(),
  ).data
  const personId = player === undefined ? PersonId.parse(playerId) : player.personId
  const person = useLiveQuery((q) =>
    q
      .from({ row: collections().people })
      .where(({ row }) => eq(row.id, personId ?? ''))
      .findOne(),
  ).data
  return useMemo(
    () => accountFactsOf(personId === undefined ? undefined : person),
    [personId, person],
  )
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

/** Who changed a shared venue, newest first. */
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

/**
 * Every Player of the person a Player or an account is: the id itself, its
 * Person's, and each Player linked to that Person (one per group, P2).
 */
function useSamePerson(playerId: PlayerId): PlayerId[] {
  useReady('players')
  const self = useLiveQuery((q) =>
    q
      .from({ row: collections().players })
      .where(({ row }) => eq(row.id, playerId))
      .findOne(),
  ).data
  const personId = self?.personId ?? playerId
  const { data: linked } = useLiveQuery((q) =>
    q.from({ row: collections().players }).where(({ row }) => eq(row.personId, personId)),
  )
  return useMemo(
    () => [
      ...new Set<PlayerId>([playerId, PlayerId.parse(personId), ...linked.map((row) => row.id)]),
    ],
    [playerId, personId, linked],
  )
}

/**
 * Every Player a person is: one per group they are in (P2), and the Player
 * under their own id where one exists, which nothing promises.
 */
export function usePersonPlayers(personId: PersonId) {
  useReady('players')
  const ownId = PlayerId.parse(personId)
  return useLiveQuery((q) =>
    q
      .from({ row: collections().players })
      .where(({ row }) => or(eq(row.personId, personId), eq(row.id, ownId))),
  ).data
}

/** Every membership of one person, across groups: through each of their Players. */
export function useMembershipsOf(playerId: PlayerId) {
  useReady('memberships')
  const ids = useSamePerson(playerId)
  return useLiveQuery((q) =>
    q.from({ row: collections().memberships }).where(({ row }) => inArray(row.playerId, ids)),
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

/** Every day still to play or being played, of every group read: never a finished one. */
export function useOpenSessions() {
  useReady('sessions')
  return useLiveQuery((q) =>
    q.from({ row: collections().sessions }).where(({ row }) => inArray(row.status, openStatuses)),
  ).data
}

const openStatuses: Session['status'][] = ['scheduled', 'live']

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

/**
 * The rules a day prepares its next match by: its own, else its group's,
 * else the defaults (`rotationRulesOf`). Takes the session the screen already
 * read, so a change to the day's rules shows at once.
 */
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

/**
 * What a pelada plays: the format of its own court, else its group's usual
 * one, and the day's own team size (`sessionPlay`). Takes the session the
 * screen already read.
 */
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

export function useLedger(groupId: GroupId) {
  useReady('ledger')
  return useLiveQuery((q) =>
    q.from({ row: collections().ledger }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

/**
 * The group's payment claims the viewer may read: their own, or all of them
 * for whoever manages the caixa (`seesClaim`; the API serves only these).
 */
export function usePaymentClaims(groupId: GroupId) {
  useReady('paymentClaims')
  return useLiveQuery((q) =>
    q.from({ row: collections().paymentClaims }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

/** The group's rateios: people who share expenses apart from the pot. */
export function usePools(groupId: GroupId) {
  useReady('pools')
  return useLiveQuery((q) =>
    q.from({ row: collections().pools }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

export function useSeriesList() {
  useReady('series')
  return useLiveQuery((q) => q.from({ row: collections().series })).data
}

/** The seasons-and-divisions leagues one group runs. */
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

/** The polls of many sessions at once, e.g. a list of days with their winners. */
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
 * Every review of one player in a group, withdrawn ones included (the
 * reviewer's own history shows them). Read them through `reviewSummary`,
 * `reviewTrend` and `reviewAccess`: who reviewed is for the organizers only.
 */
export function usePlayerReviews(groupId: GroupId, playerId: PlayerId) {
  useReady('reviews')
  return useLiveQuery((q) =>
    q
      .from({ row: collections().reviews })
      .where(({ row }) => and(eq(row.groupId, groupId), eq(row.playerId, playerId))),
  ).data
}

/** The viewer's own reviews in a group, withdrawn ones included: who they reviewed and when. */
export function useMyReviews(groupId: GroupId, reviewerId: PlayerId) {
  useReady('reviews')
  return useLiveQuery((q) =>
    q
      .from({ row: collections().reviews })
      .where(({ row }) => and(eq(row.groupId, groupId), eq(row.reviewerId, reviewerId))),
  ).data
}

/** The log of a group's attribute edits: where the overall's rises and falls come from. */
export function useAttributeChanges(groupId: GroupId) {
  useReady('attributeChanges')
  return useLiveQuery((q) =>
    q.from({ row: collections().attributeChanges }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
}

/**
 * What the group's home and the rail's Peladas and Campeonatos cards read:
 * one source, so the two never load or derive the list differently. `ready`
 * is false until both reads have arrived, and both then show the same
 * skeleton instead of mistaking "not yet" for "none".
 */
export function useRecentSource(groupId: GroupId) {
  useReady('sessions')
  const sessions = useLiveQuery((q) =>
    q.from({ row: collections().sessions }).where(({ row }) => eq(row.groupId, groupId)),
  )
  /* The championships are the group's core: held here without suspending, like the rest. */
  const core = useSubject(coreSubject(groupId))
  const rows = useSubjectRows('competitions')
  const competitions = useLiveQuery((q) =>
    rows === undefined
      ? undefined
      : q.from({ row: rows }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
  const ready = sessions.isReady && core.kind !== 'loading' && competitions !== undefined
  return useMemo(
    () => ({ ready, sessions: sessions.data, competitions: competitions ?? noCompetitions }),
    [ready, sessions.data, competitions],
  )
}

const noCompetitions: Competition[] = []
