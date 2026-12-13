import {
  withOpenDays,
  type GroupId,
  type MatchId,
  type PlayerId,
  type SessionId,
  type TrustProfile,
} from '@repo/domain'
import { useMemo } from 'react'
import { useMatchEvents, useMatches } from './day-rows'
import { useNamedQueryKept } from './named-queries'
import { useSessions } from './queries'
import { useTallies } from './day-rows'
import { useReady } from './ready'
import { daySubject } from './subjects/rows'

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
  useReady('sessions', 'tallies')
  const answer = useNamedQueryKept('trustProfile', { groupId, playerIds: [playerId] })
  const sessions = useSessions(groupId)
  /* The days the answer did not count, by its own list: a day finished since counts here until it does. */
  /* None before the first answer: every day would be open, and each is a subject to hold. */
  const open = useMemo(() => {
    if (answer === undefined) return noIds
    const counted = new Set(answer.sessionIds)
    return sessions.flatMap((session) => (counted.has(session.id) ? [] : [session.id]))
  }, [answer, sessions])
  const openTallies = useTallies(open.length === 0 ? noIds : open)
  const openDays = useMemo(() => open.map(daySubject), [open])
  const dayMatches = useMatches(openDays)
  /* Finished only: a game being played changes on every tap of the board. */
  const openMatches = useMemo(() => {
    const ids = new Set(open)
    return dayMatches.filter(
      (match) =>
        match.status === 'finished' &&
        match.context.kind === 'session' &&
        ids.has(match.context.sessionId),
    )
  }, [dayMatches, open])
  const openMatchIds = useMemo<MatchId[]>(() => openMatches.map((match) => match.id), [openMatches])
  const openEvents = useMatchEvents(openDays, openMatchIds)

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
