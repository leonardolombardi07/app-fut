import {
  pairBondsOf,
  pairKey,
  type Bond,
  type Bonds,
  type GroupId,
  type MatchEvent,
  type MatchId,
  type SessionId,
} from '@repo/domain'
import { eq, useLiveQuery } from '@tanstack/react-db'
import { useMemo } from 'react'
import { collections } from './collections'
import { useNamedQueries } from './named-queries'
import { useAttendancesOfSessions, useMatchEvents, useSessions, useTies } from './queries'
import { useReady } from './ready'

const noIds: SessionId[] = []

/** Nothing between them: what a pair the reader may not see a tie of is left with. */
function bare(bond: Bond): boolean {
  return (
    !bond.invited && !bond.vouched && bond.teammateMatches === 0 && bond.sessionsTogether === 0
  )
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
    return sessions.flatMap((session) => (counted.has(session.id) ? [] : [session]))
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
  const openMatchIds = useMemo<MatchId[]>(
    () => openMatches.map((match) => match.id),
    [openMatches],
  )
  const openEvents = useMatchEvents(openMatchIds)
  const openAttendances = useAttendancesOfSessions(openIds)

  return useMemo(() => {
    const bonds = new Map<string, Bond>()
    for (const pair of served?.pairs ?? []) {
      bonds.set(pairKey(pair.a, pair.b), {
        tie: undefined,
        invited: pair.invited,
        vouched: pair.vouched,
        teammateMatches: pair.teammateMatches,
        sessionsTogether: pair.sessionsTogether,
      })
    }
    /* Presence counts once a day is over, as on the server: a day finished since the answer. */
    const openFinished = new Set<SessionId>(
      open.flatMap((session) => (session.status === 'finished' ? [session.id] : [])),
    )
    const eventsByMatch = new Map<MatchId, MatchEvent[]>()
    for (const event of openEvents) {
      const list = eventsByMatch.get(event.matchId)
      if (list) list.push(event)
      else eventsByMatch.set(event.matchId, [event])
    }
    const added = pairBondsOf({
      ties: [],
      memberships: [],
      vouches: [],
      matches: openMatches,
      eventsByMatch,
      attendances: openAttendances,
      finishedSessionIds: openFinished,
    })
    for (const [key, more] of added) {
      const bond = bonds.get(key)
      if (bond) {
        bond.teammateMatches += more.teammateMatches
        bond.sessionsTogether += more.sessionsTogether
      } else {
        bonds.set(key, {
          tie: undefined,
          invited: false,
          vouched: false,
          teammateMatches: more.teammateMatches,
          sessionsTogether: more.sessionsTogether,
        })
      }
    }
    if (seesTies) {
      for (const tie of ties) {
        const key = pairKey(tie.a, tie.b)
        const bond = bonds.get(key)
        if (bond) bond.tie = tie.kind
        else {
          bonds.set(key, {
            tie: tie.kind,
            invited: false,
            vouched: false,
            teammateMatches: 0,
            sessionsTogether: 0,
          })
        }
      }
    }
    for (const [key, bond] of bonds) {
      if (bond.tie === undefined && bare(bond)) bonds.delete(key)
    }
    return bonds
  }, [served, open, openMatches, openEvents, openAttendances, ties, seesTies])
}
