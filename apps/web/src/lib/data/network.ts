import {
  type GroupId,
  type NetworkFacts,
  type OpenCall,
  type OpenCallId,
  type PlayerId,
  type QueryResult,
  type SessionId,
} from '@repo/domain'
import { inArray, useLiveQuery } from '@tanstack/react-db'
import { useMemo } from 'react'
import { collections } from './collections'
import { useNamedQueries } from './named-queries'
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

export function useAvailabilities() {
  useReady('availabilities')
  return useLiveQuery((q) => q.from({ row: collections().availabilities })).data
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
