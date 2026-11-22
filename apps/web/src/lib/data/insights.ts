import {
  balances,
  can,
  computeRating,
  computeRecords,
  reliabilityOf,
  rosterOf,
  showUpHistory,
  trustProfileOf,
  type Action,
  type Centavos,
  type GroupId,
  type MatchEvent,
  type MatchId,
  type Player,
  type PlayerId,
  type PlayerRecord,
  type Rating,
  type Roster,
  type SessionId,
  type Standing,
  type TeamId,
  type TrustProfile,
} from '@repo/domain'
import { useMemo } from 'react'
import { usePickedGroupId } from './current-group'
import {
  useAttendances,
  useAttendancesOfSessions,
  useLedger,
  useMatchEvents,
  useMatches,
  useMemberships,
  useMembershipsOf,
  usePeerRatings,
  useSessions,
  useTeamsOfSessions,
  useVouches,
} from './queries'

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
  /** Show-up rate in percent; absent when a player has no history. */
  reliability: Map<PlayerId, number>
  /** Positive is owed to the group. */
  balances: Map<PlayerId, Centavos>
}

/**
 * Everything derived from a group's history: results, ratings, reliability and
 * balances. Computed from the logs by the domain's projection functions.
 */
export function useGroupInsights(groupId: GroupId): GroupInsights {
  const sessions = useSessions(groupId)
  const sessionIds = useMemo(() => sessions.map((session) => session.id), [sessions])
  const teams = useTeamsOfSessions(sessionIds)
  const allMatches = useMatches()
  const matches = useMemo(() => {
    const ids = new Set(sessionIds)
    return allMatches.filter(
      (match) => match.context.kind === 'session' && ids.has(match.context.sessionId),
    )
  }, [allMatches, sessionIds])
  const matchIds = useMemo(() => matches.map((match) => match.id), [matches])
  const events = useMatchEvents(matchIds)
  const attendances = useAttendancesOfSessions(sessionIds)
  const memberships = useMemberships(groupId)
  const peerRatings = usePeerRatings(groupId)
  const ledger = useLedger(groupId)

  return useMemo(() => {
    const lineups = new Map<TeamId, readonly PlayerId[]>(
      teams.map((team) => [team.id, team.playerIds]),
    )
    const records = computeRecords(matches, lineups, groupEventsByMatch(events))
    const finished = new Set(
      sessions.filter((session) => session.status === 'finished').map((session) => session.id),
    )
    const ratings = new Map<PlayerId, Rating>()
    const reliability = new Map<PlayerId, number>()
    for (const membership of memberships) {
      const record = records.get(membership.playerId)
      ratings.set(
        membership.playerId,
        computeRating({
          adminRating: membership.adminRating,
          peerRatings: peerRatings
            .filter((rating) => rating.playerId === membership.playerId)
            .map((rating) => rating.value),
          results: {
            won: record?.won ?? 0,
            drawn: record?.drawn ?? 0,
            lost: record?.lost ?? 0,
          },
        }),
      )
      const rate = reliabilityOf(showUpHistory(membership.playerId, attendances, finished))
      if (rate !== null) reliability.set(membership.playerId, rate)
    }
    return { records, ratings, reliability, balances: balances(ledger) }
  }, [teams, matches, events, sessions, memberships, peerRatings, attendances, ledger])
}

/**
 * The group the app shows: the one picked in this browser when the viewer is
 * still in it; otherwise where they are admin, else their oldest group.
 */
export function useHomeGroupId(playerId: PlayerId): GroupId | undefined {
  const memberships = useMembershipsOf(playerId)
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

/** The derived roster of one session: confirmed, waitlist and out. */
export function useRoster(sessionId: SessionId, capacity: number): Roster {
  const attendances = useAttendances(sessionId)
  return useMemo(() => rosterOf(capacity, attendances), [capacity, attendances])
}

/**
 * The facts an entry policy can ask about one person in one group. Takes the
 * group's insights from the caller, so a screen computes them once and shares them.
 */
export function useTrustProfile(
  groupId: GroupId,
  player: Player | undefined,
  insights: GroupInsights,
): TrustProfile | undefined {
  const vouches = useVouches()
  return useMemo(() => {
    if (!player) return undefined
    const reliability = insights.reliability.get(player.id)
    return {
      ...trustProfileOf({
        player,
        vouched: vouches.some((vouch) => vouch.groupId === groupId && vouch.playerId === player.id),
        games: insights.records.get(player.id)?.games ?? 0,
        history: [],
        balance: insights.balances.get(player.id) ?? 0,
      }),
      reliability: reliability ?? null,
    }
  }, [insights, vouches, groupId, player])
}
