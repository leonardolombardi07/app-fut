import {
  withOpenDays,
  type GroupId,
  type MatchId,
  type PlayerId,
  type SessionId,
  type TrustProfile,
} from '@repo/domain'
import { eq, useLiveQuery } from '@tanstack/react-db'
import { useMemo } from 'react'
import { collections } from './collections'
import { useNamedQueryKept } from './named-queries'
import { useMatchEvents, useSessions, useTallies } from './queries'
import { useReady } from './ready'

const noIds: SessionId[] = []

/**
 * What an entry policy can ask about one player in a group: the served
 * profile of the finished days (`trustProfile`), with the games of the days
 * it did not count counted here, as `useGroupForm` does, so a game ended
 * tonight counts at once. `undefined` until the first answer, or when the
 * group does not hold the player or refused the viewer; the API decides
 * entry itself either way.
 */
export function useTrustProfile(groupId: GroupId, playerId: PlayerId): TrustProfile | undefined {
  useReady('sessions', 'matches', 'matchEvents', 'tallies')
  const answer = useNamedQueryKept('trustProfile', { groupId, playerIds: [playerId] })
  const sessions = useSessions(groupId)
  /* The days the answer did not count, by its own list: a day finished since counts here until it does. */
  const open = useMemo(() => {
    const counted = new Set(answer?.sessionIds)
    return sessions.flatMap((session) => (counted.has(session.id) ? [] : [session.id]))
  }, [answer, sessions])
  const openTallies = useTallies(open.length === 0 ? noIds : open)
  /* Finished only: a game being played changes on every tap of the board. */
  const finished = useLiveQuery((q) =>
    q.from({ row: collections().matches }).where(({ row }) => eq(row.status, 'finished')),
  ).data
  const openMatches = useMemo(() => {
    const ids = new Set(open)
    return finished.filter(
      (match) => match.context.kind === 'session' && ids.has(match.context.sessionId),
    )
  }, [finished, open])
  const openMatchIds = useMemo<MatchId[]>(() => openMatches.map((match) => match.id), [openMatches])
  const openEvents = useMatchEvents(openMatchIds)

  return useMemo(() => {
    const served = answer?.players.find((entry) => entry.playerId === playerId)
    if (served === undefined) return undefined
    const tonight = withOpenDays(new Map(), {
      sessionIds: new Set(open),
      matches: openMatches,
      matchEvents: openEvents,
      tallies: openTallies,
    }).get(playerId)
    return {
      phone: served.phone,
      identity: served.identity,
      vouched: served.vouched,
      games: served.games + (tonight?.games ?? 0),
      reliability: served.reliability ?? null,
      /*
       * Absent where the caixa does not show this reader that balance; the
       * device read no such rows before either, so it counted no debt.
       */
      hasDebt: served.hasDebt ?? false,
    }
  }, [answer, playerId, open, openMatches, openEvents, openTallies])
}
