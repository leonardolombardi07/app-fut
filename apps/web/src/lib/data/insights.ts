import {
  can,
  rosterOf,
  type Action,
  type Attendance,
  type AttributeDiff,
  type Centavos,
  type GroupId,
  type Match,
  type MatchEvent,
  type MatchId,
  type OverallChange,
  type PlayerId,
  type PlayerRecord,
  type Rating,
  type Roster,
  type SessionId,
  type SessionTally,
  type Standing,
} from '@repo/domain'
import { useMemo } from 'react'
import { usePickedGroupId } from './current-group'
import { useAttendances } from './day-rows'
import { useMemberships, useMembershipsOf } from './queries'
import { useOwnSubjects } from './viewer'

/** Group events by match once, so projections do not rescan the whole log. */
export function groupEventsByMatch(events: readonly MatchEvent[]): Map<MatchId, MatchEvent[]> {
  const byMatch = new Map<MatchId, MatchEvent[]>()
  for (const event of events) {
    const list = byMatch.get(event.matchId)
    if (list) list.push(event)
    else byMatch.set(event.matchId, [event])
  }
  return byMatch
}

export type GroupInsights = {
  records: Map<PlayerId, PlayerRecord>
  ratings: Map<PlayerId, Rating>
  /** How each player's overall moved the last time the organizers changed it. */
  overallChanges: Map<PlayerId, OverallChange>
  /** Each player's last snapshot against the one before: every number, zero moves included. */
  attributeDiffs: Map<PlayerId, AttributeDiff>
  /** Show-up rate in percent; absent when a player has no history. */
  reliability: Map<PlayerId, number>
  /** What each player owes (positive) or is owed (negative), to the pot and to each other. */
  balances: Map<PlayerId, Centavos>
  /** The logs all of it came from, so a screen that needs more does not query them again. */
  history: GroupHistory
}

export type GroupHistory = {
  matches: Match[]
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>
  /** The tally that stands for each session. */
  tallies: ReadonlyMap<SessionId, SessionTally>
  attendances: Attendance[]
  finished: ReadonlySet<SessionId>
}

/**
 * The group the app shows: the one picked in this browser when the viewer is
 * still in it; otherwise where they are admin, else their oldest group.
 */
export function useHomeGroupId(playerId: PlayerId): GroupId | undefined {
  const memberships = useMembershipsOf(playerId, useOwnSubjects())
  const picked = usePickedGroupId()
  return useMemo(() => {
    const chosen = memberships.find((membership) => membership.groupId === picked)
    if (chosen) return chosen.groupId
    const sorted = [...memberships].sort(
      (a, b) =>
        Number(b.role === 'admin') - Number(a.role === 'admin') ||
        a.joinedAt.localeCompare(b.joinedAt),
    )
    return sorted[0]?.groupId
  }, [memberships, picked])
}

/** The viewer's standing in a group, and a `can` bound to it. */
export function useStanding(groupId: GroupId, playerId: PlayerId) {
  const memberships = useMemberships(groupId)
  return useMemo(() => {
    const membership = memberships.find((row) => row.playerId === playerId)
    const standing: Standing = membership?.role ?? 'outsider'
    return {
      standing,
      membership,
      can: (action: Action): boolean => can(standing, action),
    }
  }, [memberships, playerId])
}

export function useRoster(sessionId: SessionId, capacity: number | undefined): Roster {
  const attendances = useAttendances(sessionId)
  return useMemo(() => rosterOf(capacity, attendances), [capacity, attendances])
}
