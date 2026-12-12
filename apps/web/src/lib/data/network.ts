import {
  type CallRole,
  type CompetitionId,
  type DiscoverFeedItem,
  type GroupId,
  type NetworkFacts,
  type OpenCall,
  type OpenCallId,
  type PlayerCall,
  type Player,
  type PlayerId,
  type QueryResult,
  type SessionId,
  type TeamId,
  type VenueId,
} from '@repo/domain'
import { eq, inArray, useLiveQuery } from '@tanstack/react-db'
import { useMemo } from 'react'
import { collections } from './collections'
import { useFreePlayerPages, useNamedQueries, useNamedQueryPages } from './named-queries'
import { useViewer } from './persona'
import { useReady } from './ready'

/*
 * What the network sees of people: their cards come from a named query, as
 * the API answers it (in the prototype, the mock, with the same code).
 */

/** Everyone's role in a few groups: how each group's policy sees the people asking. */
export function useMembershipsIn(groupIds: readonly GroupId[]) {
  useReady('memberships')
  const ids = useMemo(() => [...groupIds], [groupIds])
  return useLiveQuery((q) =>
    q.from({ row: collections().memberships }).where(({ row }) => inArray(row.groupId, ids)),
  ).data
}

/** Every post that someone is free: the keeper hiring still reads it whole (`goleiro/-index/hiring.tsx`). */
export function useAvailabilities() {
  useReady('availabilities')
  return useLiveQuery((q) => q.from({ row: collections().availabilities })).data
}

/** The viewer's own posts that they are free (their `me`): what Descobrir offers to edit. */
export function useOwnAvailabilities(playerId: PlayerId) {
  useReady('availabilities')
  return useLiveQuery((q) =>
    q.from({ row: collections().availabilities }).where(({ row }) => eq(row.playerId, playerId)),
  ).data
}

/** One open post as `freePlayers` sends it: the post, and what recognises its player. */
export type FreePlayer = QueryResult<'freePlayers'>['posts'][number]

/**
 * Who posted that they are free, newest first, a page at a time
 * (`freePlayers`): for whoever runs a group's calls, who invites them. Not
 * the list of every post, which grows with the country.
 */
export function useFreePlayers() {
  return useFreePlayerPages({})
}

/**
 * These players' open posts alone (`freePlayers` by id): someone opened by
 * the address or picked to compare, whose post may lie on a page not loaded.
 */
export function useFreePlayersById(playerIds: readonly PlayerId[]): FreePlayer[] {
  const inputs = useMemo(() => {
    const ids = [...new Set(playerIds)].sort()
    const chunks: { playerIds: PlayerId[] }[] = []
    for (let start = 0; start < ids.length; start += cardsPerQuestion) {
      chunks.push({ playerIds: ids.slice(start, start + cardsPerQuestion) })
    }
    return chunks
  }, [playerIds])
  const answers = useNamedQueries('freePlayers', inputs)
  return useMemo(() => answers.flatMap((answer) => answer.posts), [answers])
}

/** The open calls of these groups: those the viewer answers for, in their groups' core. */
export function useOpenCallsIn(groupIds: readonly GroupId[]) {
  useReady('openCalls')
  const ids = useMemo(() => [...groupIds], [groupIds])
  return useLiveQuery((q) =>
    q.from({ row: collections().openCalls }).where(({ row }) => inArray(row.groupId, ids)),
  ).data
}

/** These groups' rows: the viewer's own, or named where they look. */
export function useGroupsIn(groupIds: readonly GroupId[]) {
  useReady('groups')
  const ids = useMemo(() => [...groupIds], [groupIds])
  return useLiveQuery((q) =>
    q.from({ row: collections().groups }).where(({ row }) => inArray(row.id, ids)),
  ).data
}

/** These venues: those a subject on screen names, never the country's directory. */
export function useVenuesIn(venueIds: readonly VenueId[]) {
  useReady('venues')
  const ids = useMemo(() => [...venueIds], [venueIds])
  return useLiveQuery((q) =>
    q.from({ row: collections().venues }).where(({ row }) => inArray(row.id, ids)),
  ).data
}

/** These players' rows, by id: those the rows on screen name. */
export function usePlayersIn(playerIds: readonly PlayerId[]): Map<PlayerId, Player> {
  useReady('players')
  const ids = useMemo(() => [...playerIds], [playerIds])
  const { data } = useLiveQuery((q) =>
    q.from({ row: collections().players }).where(({ row }) => inArray(row.id, ids)),
  )
  return useMemo(() => new Map(data.map((player) => [player.id, player])), [data])
}

/** At most this many ids per question: the queries' own limit. */
const cardsPerQuestion = 100

/**
 * One card per person asked for; a minor, or someone unknown, gets none.
 * Answered by the API (`networkCards`), which reads every group's days for
 * it and sends the card alone, never the rows behind it nor what the person
 * shares with the network (`contact`). Waits for its answer, like a list read.
 */
export function useNetworkCards(playerIds: readonly PlayerId[]): Map<PlayerId, NetworkFacts> {
  const inputs = useMemo(() => {
    const ids = [...new Set(playerIds)].sort()
    const chunks: { playerIds: PlayerId[] }[] = []
    for (let start = 0; start < ids.length; start += cardsPerQuestion) {
      chunks.push({ playerIds: ids.slice(start, start + cardsPerQuestion) })
    }
    return chunks
  }, [playerIds])
  const answers = useNamedQueries('networkCards', inputs)
  return useMemo(() => {
    const cards = new Map<PlayerId, NetworkFacts>()
    for (const answer of answers) {
      for (const card of answer.cards) {
        /* Not said is absent in the answer and `undefined` on the card. */
        cards.set(card.playerId, { ...card, position: card.position, foot: card.foot })
      }
    }
    return cards
  }, [answers])
}

/** The pelada behind an open call, as someone outside its group may know it. */
export type CallSession = QueryResult<'callSessions'>['sessions'][number]

/**
 * The peladas behind these calls, by session id, from every group: answered
 * by the API (`callSessions`) with when, where and how only, since a list
 * gives a reader only their own groups' peladas. Waits for its answer.
 */
export function useCallSessions(calls: readonly OpenCall[]): Map<SessionId, CallSession> {
  const inputs = useMemo(() => {
    const ids: OpenCallId[] = [
      ...new Set(calls.flatMap((call) => (call.kind === 'session' ? [call.id] : []))),
    ].sort()
    const chunks: { callIds: OpenCallId[] }[] = []
    for (let start = 0; start < ids.length; start += cardsPerQuestion) {
      chunks.push({ callIds: ids.slice(start, start + cardsPerQuestion) })
    }
    return chunks
  }, [calls])
  const answers = useNamedQueries('callSessions', inputs)
  return useMemo(() => {
    const sessions = new Map<SessionId, CallSession>()
    for (const answer of answers) {
      for (const session of answer.sessions) sessions.set(session.sessionId, session)
    }
    return sessions
  }, [answers])
}

type CompetitionAnswer = QueryResult<'callCompetitions'>['competitions'][number]

/** A team of a call's championship: its chosen name, if any, and how many play for it. */
export type CallCompetitionTeam = { id: TeamId; name?: string | undefined; players: number }

/** The championship behind an open call, as someone outside its group may know it. */
export type CallCompetition = Omit<CompetitionAnswer, 'competitionId' | 'teams'> & {
  id: CompetitionId
  teams: readonly CallCompetitionTeam[]
}

/**
 * The championships behind these calls, by call id (the next games are the
 * call's team's), from every group: answered by the API (`callCompetitions`)
 * with names and counts only. Waits for its answer.
 */
export function useCallCompetitions(calls: readonly OpenCall[]): Map<OpenCallId, CallCompetition> {
  const inputs = useMemo(() => {
    const ids: OpenCallId[] = [
      ...new Set(calls.flatMap((call) => (call.kind === 'session' ? [] : [call.id]))),
    ].sort()
    const chunks: { callIds: OpenCallId[] }[] = []
    for (let start = 0; start < ids.length; start += cardsPerQuestion) {
      chunks.push({ callIds: ids.slice(start, start + cardsPerQuestion) })
    }
    return chunks
  }, [calls])
  const answers = useNamedQueries('callCompetitions', inputs)
  return useMemo(() => {
    const competitions = new Map<OpenCallId, CallCompetition>()
    for (const answer of answers) {
      for (const { competitionId, teams, ...competition } of answer.competitions) {
        competitions.set(competition.callId, {
          ...competition,
          id: competitionId,
          teams: teams.map((team) => ({ id: team.teamId, name: team.name, players: team.players })),
        })
      }
    }
    return competitions
  }, [answers])
}

/** A group named by one of the viewer's calls: its name and look, no picture. */
export type CallGroup = QueryResult<'myCalls'>['groups'][number]

const askedOnce = [{}]

/**
 * The calls for a player that concern the viewer, from every group: those they
 * answered or were invited to, and the open goalkeeper offers the feed makes
 * them. Answered by the API (`myCalls`), since a list gives a reader only
 * their own groups' calls. Each call's `applications` holds the viewer's own
 * answer alone, never anyone else's. Waits for its answer.
 */
export function useMyCalls(): { calls: PlayerCall[]; groups: ReadonlyMap<GroupId, CallGroup> } {
  const viewer = useViewer().playerId
  const [answer] = useNamedQueries('myCalls', askedOnce)
  return useMemo(() => {
    const calls = (answer?.calls ?? []).map(({ mine, ...call }): PlayerCall => ({
      ...call,
      applications: mine === undefined ? [] : [{ ...mine, playerId: viewer }],
    }))
    const groups = new Map((answer?.groups ?? []).map((group) => [group.groupId, group]))
    return { calls, groups }
  }, [answer, viewer])
}

/** What the feed's chips narrow it to. */
export type DiscoverFilter = {
  kind: 'session' | 'competition' | undefined
  role: CallRole | undefined
}

/**
 * The network feed, page by page in its own order (`discoverFeed`): other
 * groups' calls the viewer may answer, with what a card shows and nothing of
 * who else answered. The calls inviting the viewer come with the first page.
 */
export function useDiscoverFeed(filter: DiscoverFilter) {
  return useNamedQueryPages('discoverFeed', {
    ...(filter.kind === undefined ? {} : { kind: filter.kind }),
    ...(filter.role === undefined ? {} : { role: filter.role }),
  })
}

/**
 * One call as the feed shows it (`discoverFeed` by `callId`), if the feed
 * offers it to the viewer or it invites them: what a panel opened by its
 * address reads, without the list of every call. Waits for its answer.
 */
export function useDiscoverCall(callId: OpenCallId): DiscoverFeedItem | undefined {
  const inputs = useMemo(() => [{ callId }], [callId])
  const [answer] = useNamedQueries('discoverFeed', inputs)
  return answer?.items[0]
}
