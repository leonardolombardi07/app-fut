import {
  bondsWithOpenDays,
  type Bonds,
  type GroupId,
  type MatchEvent,
  type MatchId,
  type SessionId,
} from '@repo/domain'
import { eq, useLiveQuery } from '@tanstack/react-db'
import { useMemo } from 'react'
import { collections } from './collections'
import { useAskAhead, useNamedQueries } from './named-queries'
import { useAttendancesOfSessions, useMatchEvents, useSessions, useTies } from './queries'
import { useReady } from './ready'

const noIds: SessionId[] = []

/**
 * Asks for a group's form and bonds at once. A screen that reads both
 * (`useGroupForm`, then `useGroupBonds`) calls this first, so it waits for one
 * round trip and not two: each read suspends until its own answer is in.
 */
export function useAskGroupFormAndBonds(groupId: GroupId): void {
  useAskAhead('groupForm', { groupId })
  useAskAhead('groupBonds', { groupId })
}

/**
 * Who in a group has anything between them: the served bonds of its finished
 * days (`groupBonds`), with the days the answer has not counted yet counted
 * here, so tonight's games show in the teams as they end. What organizers
 * declared is the group's live list for a reader who sees ties, and left out
 * for anyone else, an organizer on a screen that never shows ties included.
 */
export function useGroupBonds(groupId: GroupId, seesTies: boolean): Bonds {
  useReady('sessions', 'matches', 'matchEvents', 'attendances', 'ties')
  const [served] = useNamedQueries('groupBonds', [{ groupId }])
  const sessions = useSessions(groupId)
  const ties = useTies(groupId)

  /* Which days the answer counted is read from the answer, never from a day's status. */
  const open = useMemo(() => {
    const counted = new Set<SessionId>(served?.sessionIds ?? [])
    return sessions.filter((session) => !counted.has(session.id))
  }, [sessions, served])
  const openIds = useMemo(
    () => (open.length === 0 ? noIds : open.map((session) => session.id)),
    [open],
  )
  /* Finished games only: a game being played changes on every tap of the board. */
  const finished = useLiveQuery((q) =>
    q.from({ row: collections().matches }).where(({ row }) => eq(row.status, 'finished')),
  ).data
  const openMatches = useMemo(() => {
    const ids = new Set(openIds)
    return finished.filter(
      (match) => match.context.kind === 'session' && ids.has(match.context.sessionId),
    )
  }, [finished, openIds])
  const openMatchIds = useMemo<MatchId[]>(() => openMatches.map((match) => match.id), [openMatches])
  const openEvents = useMatchEvents(openMatchIds)
  const openAttendances = useAttendancesOfSessions(openIds)

  return useMemo(() => {
    const eventsByMatch = new Map<MatchId, MatchEvent[]>()
    for (const event of openEvents) {
      const list = eventsByMatch.get(event.matchId)
      if (list) list.push(event)
      else eventsByMatch.set(event.matchId, [event])
    }
    return bondsWithOpenDays(
      served?.pairs ?? [],
      {
        matches: openMatches,
        eventsByMatch,
        attendances: openAttendances,
        /* Presence counts once a day is over, as on the server: a day finished since the answer. */
        finishedSessionIds: new Set(
          open.flatMap((session) => (session.status === 'finished' ? [session.id] : [])),
        ),
      },
      seesTies ? ties : undefined,
    )
  }, [served, open, openMatches, openEvents, openAttendances, ties, seesTies])
}
