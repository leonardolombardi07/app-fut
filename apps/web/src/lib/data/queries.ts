import {
  membershipOfPlayer,
  type Competition,
  type Group,
  type Invite,
  type Membership,
  type Pool,
  type Series,
  type Tie,
  type Venue,
  type OpenCall,
  type VenueChange,
  type VenueMedia,
  type AttributeChange,
  type Booking,
  type Review,
  type SubjectKey,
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
  VenueId,
  dayLabelsMax,
  type QueryInput,
  type QueryResult,
} from '@repo/domain'
import { and, eq, inArray, or, useLiveQuery } from '@tanstack/react-db'
import { useMemo } from 'react'
import { collections } from './collections'
import {
  seenDayLabels,
  seenVenues,
  useGroupFactsKept,
  useNamedQueries,
  useNamedQueriesSoon,
  useWholeHistory,
} from './named-queries'
import { useVenuePage } from './venue-page'
import { useOwnSubjects, useViewer } from './viewer'
import { useReady } from './ready'
import { useHolding, useSubject, useSubjectsReady } from './subjects/ready'
import { coreSubject, daySubject, distinctKeys, meSubject, useSubjectRows } from './subjects/rows'

/*
 * Read side. Each hook is one narrow live query: it re-renders its caller only
 * when rows it selected change. Joins and projections are done by the caller
 * with the pure functions from @repo/domain.
 */

/**
 * Every Player the old whole lists loaded. The venue screens only, until the
 * venue directory moves (piece 9, plan): a venue's managers, bookers and who
 * changed it belong to no subject. Goes with the old layer.
 */
/**
 * The Players of the viewer's own groups, and their own: the people a venue's
 * page may name (who changed it, who runs it, who asked for a booking) as far
 * as the viewer already knows them; anyone else is "someone".
 */
export function useKnownPlayers(): Map<PlayerId, Player> {
  const viewer = useViewer()
  const own = useOwnSubjects()
  const mine = useMembershipsOf(viewer.playerId, own)
  const keys = useMemo(
    () => [...own, ...mine.map((membership) => coreSubject(membership.groupId))],
    [own, mine],
  )
  return usePlayers(keys)
}

/**
 * The Players the subjects named hold or name (`coreSubject` for a group's
 * members, `daySubject` and `cupSubject` for who plays there), by id. Rows of
 * other held subjects share the collection, so this is for looking a Player
 * up: a group's members are `useMemberships`.
 */
export function usePlayers(keys: readonly SubjectKey[]): Map<PlayerId, Player> {
  useSubjectsReady(...distinctKeys(keys))
  const rows = useSubjectRows('players')
  const data = useLiveQuery((q) =>
    rows === undefined || keys.length === 0 ? undefined : q.from({ row: rows }),
  ).data
  return useMemo(() => new Map((data ?? noPlayers).map((player) => [player.id, player])), [data])
}

/**
 * A player by id; for an account's own id with no Player of that id (someone
 * who signed up after Person and Player, in no group yet), their Person, read
 * as their profile.
 */
export function usePlayer(playerId: PlayerId, keys: readonly SubjectKey[]): Player | undefined {
  useSubjectsReady(...distinctKeys(keys))
  const players = useSubjectRows('players')
  const people = useSubjectRows('people')
  const personId = PersonId.parse(playerId)
  const player = useLiveQuery((q) =>
    players === undefined
      ? undefined
      : q
          .from({ row: players })
          .where(({ row }) => eq(row.id, playerId))
          .findOne(),
  ).data
  const person = useLiveQuery((q) =>
    people === undefined
      ? undefined
      : q
          .from({ row: people })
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
export function useAccountFacts(playerId: PlayerId, keys: readonly SubjectKey[]): AccountFacts {
  useSubjectsReady(...distinctKeys(keys))
  const players = useSubjectRows('players')
  const people = useSubjectRows('people')
  const player = useLiveQuery((q) =>
    players === undefined
      ? undefined
      : q
          .from({ row: players })
          .where(({ row }) => eq(row.id, playerId))
          .findOne(),
  ).data
  const personId = player === undefined ? PersonId.parse(playerId) : player.personId
  const person = useLiveQuery((q) =>
    people === undefined
      ? undefined
      : q
          .from({ row: people })
          .where(({ row }) => eq(row.id, personId ?? ''))
          .findOne(),
  ).data
  return useMemo(
    () => accountFactsOf(personId === undefined ? undefined : person),
    [personId, person],
  )
}

/** A venue by id: any venue, the directory's (`useVenuesById`). Its own screen reads `useVenuePage`. */
export function useVenue(venueId: VenueId): Venue | undefined {
  return useVenuesById([venueId])[0]
}

/** Who changed a shared venue, newest first. */
export function useVenueChanges(venueId: VenueId): VenueChange[] {
  return useVenuePage(venueId).changes
}

/** Every booking of a venue, whatever became of it: callers pick with `holdsCourt`. */
export function useBookings(venueId: VenueId): Booking[] {
  return useVenuePage(venueId).bookings
}

/** A venue's own photos and videos, taken-down ones included: callers use `shownVenueMedia`. */
export function useVenueMedia(venueId: VenueId): VenueMedia[] {
  return useVenuePage(venueId).media
}

/**
 * The groups the viewer's own subject names: each group they are in, whole,
 * and the face of one that invites them (`me` carries them beside it). With
 * them, any other group a held subject names (a championship's), as read.
 * A group's change is logged in its core alone, so the cores of their groups
 * are held too, not waited for: an edit reaches the row `me` brought.
 */
export function useGroups(): Group[] {
  const own = useOwnSubjects()
  useSubjectsReady(...own)
  const { playerId } = useViewer()
  const memberships = useMembershipsOf(playerId, own)
  useHolding(distinctKeys(memberships.map((membership) => coreSubject(membership.groupId))))
  const rows = useSubjectRows('groups')
  return (
    useLiveQuery((q) => (rows === undefined ? undefined : q.from({ row: rows }))).data ?? noGroups
  )
}

const noGroups: Group[] = []

export function useGroup(groupId: GroupId): Group | undefined {
  useSubjectsReady(coreSubject(groupId))
  const rows = useSubjectRows('groups')
  return useLiveQuery((q) =>
    rows === undefined
      ? undefined
      : q
          .from({ row: rows })
          .where(({ row }) => eq(row.id, groupId))
          .findOne(),
  ).data
}

/**
 * A group's members, from its core: each member Player seen as a membership
 * (`membershipOfPlayer`). None where the reader may not read the core (a
 * player hired for one day reads that day only).
 */
export function useMemberships(groupId: GroupId): Membership[] {
  useSubjectsReady(coreSubject(groupId))
  const rows = useSubjectRows('players')
  const members = useLiveQuery((q) =>
    rows === undefined
      ? undefined
      : q.from({ row: rows }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
  return useMemo(
    () => (members ?? noPlayers).flatMap((player) => membershipOfPlayer(player) ?? []),
    [members],
  )
}

/**
 * Every Player of the person a Player or an account is: the id itself, its
 * Person's, and each Player linked to that Person (one per group, P2).
 */
function useSamePerson(playerId: PlayerId): PlayerId[] {
  const players = useSubjectRows('players')
  const self = useLiveQuery((q) =>
    players === undefined
      ? undefined
      : q
          .from({ row: players })
          .where(({ row }) => eq(row.id, playerId))
          .findOne(),
  ).data
  const personId = self?.personId ?? playerId
  const linked = useLiveQuery((q) =>
    players === undefined
      ? undefined
      : q.from({ row: players }).where(({ row }) => eq(row.personId, personId)),
  ).data
  return useMemo(
    () => [
      ...new Set<PlayerId>([
        playerId,
        PlayerId.parse(personId),
        ...(linked ?? noPlayers).map((row) => row.id),
      ]),
    ],
    [playerId, personId, linked],
  )
}

/**
 * Every Player a person is: one per group they are in (P2), and the Player
 * under their own id where one exists, which nothing promises.
 */
export function usePersonPlayers(personId: PersonId): Player[] {
  useSubjectsReady(meSubject(personId))
  const players = useSubjectRows('players')
  const ownId = PlayerId.parse(personId)
  return (
    useLiveQuery((q) =>
      players === undefined
        ? undefined
        : q
            .from({ row: players })
            .where(({ row }) => or(eq(row.personId, personId), eq(row.id, ownId))),
    ).data ?? noPlayers
  )
}

/** Every membership of one person, across groups: through each of their Players. */
export function useMembershipsOf(playerId: PlayerId, keys: readonly SubjectKey[]): Membership[] {
  useSubjectsReady(...distinctKeys(keys))
  const ids = useSamePerson(playerId)
  const players = useSubjectRows('players')
  const theirs = useLiveQuery((q) =>
    players === undefined
      ? undefined
      : q.from({ row: players }).where(({ row }) => inArray(row.id, ids)),
  ).data
  return useMemo(
    () => (theirs ?? noPlayers).flatMap((player) => membershipOfPlayer(player) ?? []),
    [theirs],
  )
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

export function useInvites(groupId: GroupId): Invite[] {
  useSubjectsReady(coreSubject(groupId))
  const rows = useSubjectRows('invites')
  return (
    useLiveQuery((q) =>
      rows === undefined
        ? undefined
        : q.from({ row: rows }).where(({ row }) => eq(row.groupId, groupId)),
    ).data ?? noInvites
  )
}

/**
 * A group's days still to play or being played, from its core. A finished day
 * leaves the core for the history, so what a served answer has not counted
 * yet is among these.
 */
export function useGroupOpenSessions(groupId: GroupId): Session[] {
  useSubjectsReady(coreSubject(groupId))
  const rows = useSubjectRows('sessions')
  return (
    useLiveQuery((q) =>
      rows === undefined
        ? undefined
        : q
            .from({ row: rows })
            .where(({ row }) => and(eq(row.groupId, groupId), inArray(row.status, openStatuses))),
    ).data ?? noSessions
  )
}

/** How a day is named: when it was, its own name, where, and whether it was played. */
export type DayLabel = Pick<Session, 'id' | 'startsAt' | 'name' | 'venueId' | 'status'>

/** The ids a screen names that the core does not hold, a question per `dayLabelsMax`. */
function dayLabelInputs(
  groupId: GroupId,
  sessionIds: readonly SessionId[],
  open: readonly Session[],
): QueryInput<'dayLabels'>[] {
  const held = new Set<string>(open.map((session) => session.id))
  const ids = [...new Set(sessionIds)].filter((id) => !held.has(id)).sort()
  const inputs: QueryInput<'dayLabels'>[] = []
  for (let start = 0; start < ids.length; start += dayLabelsMax) {
    inputs.push({ groupId, sessionIds: ids.slice(start, start + dayLabelsMax), latest: 0 })
  }
  return inputs
}

/** An answer the device can give already: every day it asks was named by an earlier one. */
function knownDayLabels(groupId: GroupId) {
  return function known(input: QueryInput<'dayLabels'>): QueryResult<'dayLabels'> | undefined {
    const asked = input.sessionIds ?? []
    if ((input.latest ?? 0) > 0 || asked.length === 0) return undefined
    const seen = seenDayLabels(groupId)
    const days = asked.flatMap((id) => seen.get(id) ?? [])
    return days.length === asked.length ? { groupId, days } : undefined
  }
}

function labelsOf(
  open: readonly Session[],
  answers: readonly (QueryResult<'dayLabels'> | undefined)[],
): ReadonlyMap<SessionId, DayLabel> {
  const labels = new Map<SessionId, DayLabel>()
  for (const answer of answers) for (const day of answer?.days ?? []) labels.set(day.id, day)
  /* A day still open is the core's, as it is now. */
  for (const session of open) labels.set(session.id, session)
  return labels
}

/**
 * How a group's days are named, however old: the open ones from its core,
 * and the days a screen names and the `latest` finished ones from
 * `dayLabels`, which only its members are told. Waits for them, unless every
 * day asked was named before.
 */
export function useDayLabels(
  groupId: GroupId,
  sessionIds: readonly SessionId[],
  latest = 0,
): ReadonlyMap<SessionId, DayLabel> {
  const open = useGroupOpenSessions(groupId)
  const inputs = useMemo(
    () => [
      ...(latest > 0 ? [{ groupId, sessionIds: [], latest }] : []),
      ...dayLabelInputs(groupId, sessionIds, open),
    ],
    [groupId, sessionIds, open, latest],
  )
  const answers = useNamedQueries('dayLabels', inputs, knownDayLabels(groupId))
  return useMemo(() => labelsOf(open, answers), [open, answers])
}

/** `useDayLabels` without waiting: a day not named yet fills in when its answer comes. */
export function useDayLabelsSoon(
  groupId: GroupId,
  sessionIds: readonly SessionId[],
): ReadonlyMap<SessionId, DayLabel> {
  const open = useGroupOpenSessions(groupId)
  const inputs = useMemo(
    () => dayLabelInputs(groupId, sessionIds, open),
    [groupId, sessionIds, open],
  )
  const answers = useNamedQueriesSoon('dayLabels', inputs, knownDayLabels(groupId))
  return useMemo(() => labelsOf(open, answers), [open, answers])
}

/** A group's own court bookings, from its core: a booking for the venue itself is in no group's. */
export function useGroupBookings(groupId: GroupId): Booking[] {
  useSubjectsReady(coreSubject(groupId))
  const rows = useSubjectRows('bookings')
  return (
    useLiveQuery((q) =>
      rows === undefined
        ? undefined
        : q.from({ row: rows }).where(({ row }) => eq(row.groupId, groupId)),
    ).data ?? noBookings
  )
}

/**
 * The days still to play or being played of these groups (each group's core)
 * and of these days (a day someone was hired to play, in a group they are
 * not in: its own subject, missing where the group does not open it to them).
 */
export function useOpenSessionsOf(
  groupIds: readonly GroupId[],
  dayIds: readonly SessionId[],
): Session[] {
  useSubjectsReady(...distinctKeys([...groupIds.map(coreSubject), ...dayIds.map(daySubject)]))
  const rows = useSubjectRows('sessions')
  return (
    useLiveQuery((q) =>
      rows === undefined || groupIds.length + dayIds.length === 0
        ? undefined
        : q
            .from({ row: rows })
            .where(({ row }) =>
              and(
                inArray(row.status, openStatuses),
                or(inArray(row.groupId, [...groupIds]), inArray(row.id, [...dayIds])),
              ),
            ),
    ).data ?? noSessions
  )
}

const openStatuses: Session['status'][] = ['scheduled', 'live']

/**
 * The rules a day prepares its next match by: its own, else its group's,
 * else the defaults (`rotationRulesOf`). Takes the session the screen already
 * read, so a change to the day's rules shows at once.
 */
export function useRotationRules(session: Pick<Session, 'groupId' | 'rotation'>): RotationRules {
  const group = useGroup(session.groupId)
  const { rotation } = session
  return useMemo(() => rotationRulesOf({ rotation }, group), [rotation, group])
}

/**
 * What a group usually plays, format and team size: what the court of its
 * main usual day says, since a group has neither of its own (`groupPlay`).
 * A group that is not known gets the fallback.
 */
export function useGroupPlay(groupId: GroupId): Play {
  const group = useGroup(groupId)
  const venues = useHeldVenues()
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
  const group = useGroup(session.groupId)
  const venues = useHeldVenues()
  const { venueId, courtId, playersPerTeam } = session
  return useMemo(
    () => sessionPlay({ venueId, courtId, playersPerTeam }, group, venues),
    [venueId, courtId, playersPerTeam, group, venues],
  )
}

/**
 * The venues the held subjects name (a day's court, a group's usual ones):
 * named rows, so the caller's own subject must be held already. What looks a
 * venue up by id reads these; a list of every venue is the directory's
 * (`useVenueDirectoryPages`).
 */
function useHeldVenues(): Venue[] {
  const rows = useSubjectRows('venues')
  return (
    useLiveQuery((q) => (rows === undefined ? undefined : q.from({ row: rows }))).data ?? noVenues
  )
}

/** Who to keep together or apart. For organizers: gate the caller on `ties.view`. */
export function useTies(groupId: GroupId): Tie[] {
  useSubjectsReady(coreSubject(groupId))
  const rows = useSubjectRows('ties')
  return (
    useLiveQuery((q) =>
      rows === undefined
        ? undefined
        : q.from({ row: rows }).where(({ row }) => eq(row.groupId, groupId)),
    ).data ?? noTies
  )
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
export function usePools(groupId: GroupId): Pool[] {
  useSubjectsReady(coreSubject(groupId))
  const rows = useSubjectRows('pools')
  return (
    useLiveQuery((q) =>
      rows === undefined
        ? undefined
        : q.from({ row: rows }).where(({ row }) => eq(row.groupId, groupId)),
    ).data ?? noPools
  )
}

export function useSeriesList() {
  useReady('series')
  return useLiveQuery((q) => q.from({ row: collections().series })).data
}

/** The seasons-and-divisions leagues one group runs. */
export function useGroupSeries(groupId: GroupId): Series[] {
  useSubjectsReady(coreSubject(groupId))
  const rows = useSubjectRows('series')
  return (
    useLiveQuery((q) =>
      rows === undefined
        ? undefined
        : q.from({ row: rows }).where(({ row }) => eq(row.groupId, groupId)),
    ).data ?? noSeries
  )
}

export function useVouches() {
  useReady('vouches')
  return useLiveQuery((q) => q.from({ row: collections().vouches })).data
}

/** A group's calls for players, open and closed, from its core. */
export function useGroupOpenCalls(groupId: GroupId): OpenCall[] {
  useSubjectsReady(coreSubject(groupId))
  const rows = useSubjectRows('openCalls')
  return (
    useLiveQuery((q) =>
      rows === undefined
        ? undefined
        : q.from({ row: rows }).where(({ row }) => eq(row.groupId, groupId)),
    ).data ?? noCalls
  )
}

/**
 * The venues a group's screens name, for looking one up by id: those its
 * core names (its days still open, its usual places) and those the days
 * and championships served to it name (`groupFacts`), however old. Never a
 * list to offer: a place to choose is the directory's.
 */
export function useGroupVenues(groupId: GroupId): Venue[] {
  const named = useNamedVenues([coreSubject(groupId)])
  const facts = useGroupFactsKept(groupId)
  const served = facts.status === 'ready' ? facts.venues : noVenues
  return useMemo(() => {
    if (served.length === 0) return named
    const byId = new Map(served.map((venue) => [venue.id, venue]))
    /* A held venue is the newer copy: the served answer may be up to half a minute old. */
    for (const venue of named) byId.set(venue.id, venue)
    return [...byId.values()]
  }, [named, served])
}

/**
 * The venues the subjects named carry as named rows (a day's court, a group's
 * usual places), for looking a venue up by id. A list of every venue is the
 * directory's (`useVenueDirectoryPages`).
 */
export function useNamedVenues(keys: readonly SubjectKey[]): Venue[] {
  useSubjectsReady(...distinctKeys(keys))
  return useHeldVenues()
}

/** At most this many venues per question (`venueDirectoryMax`). */
const venuesPerQuestion = 50

/**
 * These venues by id, from what the device holds (the subjects' named rows,
 * live) or has been told (`seenVenues`), else from the directory
 * (`venueDirectory` with `ids`): a form's places, picked in the directory and
 * held by no subject yet. Waits only for a venue the device has never seen.
 */
export function useVenuesById(venueIds: readonly VenueId[]): Venue[] {
  const held = useHeldVenues()
  const wanted = [...new Set(venueIds)].sort().join(' ')
  const inputs = useMemo(() => {
    const have = new Set<string>(held.map((venue) => venue.id))
    const missing = wanted === '' ? [] : wanted.split(' ').filter((id) => !have.has(id))
    const chunks: { ids: VenueId[]; limit: number }[] = []
    for (let start = 0; start < missing.length; start += venuesPerQuestion) {
      const ids = missing.slice(start, start + venuesPerQuestion).map((id) => VenueId.parse(id))
      chunks.push({ ids, limit: ids.length })
    }
    return chunks
  }, [wanted, held])
  const answers = useNamedQueries('venueDirectory', inputs, (input) => {
    const seen = seenVenues()
    const venues = (input.ids ?? []).flatMap((id) => seen.get(id) ?? [])
    return venues.length === (input.ids ?? []).length ? { venues, nextCursor: null } : undefined
  })
  return useMemo(() => {
    const byId = new Map<string, Venue>()
    for (const answer of answers) for (const venue of answer.venues) byId.set(venue.id, venue)
    for (const venue of held) byId.set(venue.id, venue)
    return wanted === '' ? noVenues : wanted.split(' ').flatMap((id) => byId.get(id) ?? [])
  }, [answers, held, wanted])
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
export function useMyReviews(groupId: GroupId, reviewerId: PlayerId): Review[] {
  /* Every page: who was reviewed already decides what is offered next. */
  return useWholeHistory('reviews', groupId, { reviewer: reviewerId }).rows
}

/**
 * The log of a group's attribute edits: where the overall's rises and falls
 * come from. The served history, every page, with this device's own edits
 * still on their way laid over it (they wait in the subject collection, where
 * the outbox shows them), so a line shows the moment it is made.
 */
export function useAttributeChanges(groupId: GroupId): AttributeChange[] {
  const { rows: served } = useWholeHistory('attributeChanges', groupId, {})
  const held = useSubjectRows('attributeChanges')
  const waiting = useLiveQuery((q) =>
    held === undefined
      ? undefined
      : q.from({ row: held }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
  return useMemo(() => {
    if (waiting === undefined || waiting.length === 0) return served
    const ids = new Set(served.map((row) => row.id))
    return [...served, ...waiting.filter((row) => !ids.has(row.id))]
  }, [served, waiting])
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
const noPlayers: Player[] = []
const noSessions: Session[] = []
const noCalls: OpenCall[] = []
const noBookings: Booking[] = []
const noInvites: Invite[] = []
const noVenues: Venue[] = []
const noTies: Tie[] = []
const noPools: Pool[] = []
const noSeries: Series[] = []
