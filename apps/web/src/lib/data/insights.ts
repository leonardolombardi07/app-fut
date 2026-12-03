import {
  balances,
  can,
  computeBonds,
  computeRating,
  computeRecords,
  currentTallies,
  defaultPosition,
  lastDiffs,
  lastOverallChanges,
  overallOf,
  reliabilityOf,
  rosterOf,
  showUpHistory,
  trustProfileOf,
  untrackedGames,
  type Action,
  type Attendance,
  type Bonds,
  type Centavos,
  type GroupId,
  type Match,
  type MatchEvent,
  type MatchId,
  type AttributeDiff,
  type OverallChange,
  type Position,
  type Player,
  type PlayerId,
  type PlayerRecord,
  type Rating,
  type Roster,
  type SessionId,
  type SessionTally,
  type Standing,
  type TrustProfile,
} from '@repo/domain'
import { useMemo } from 'react'
import { usePickedGroupId } from './current-group'
import {
  useAttendances,
  useAttendancesOfSessions,
  useAttributeChanges,
  useLedger,
  useMatchEvents,
  useMatches,
  useMemberships,
  useMembershipsOf,
  usePeerRatings,
  usePlayers,
  useSessions,
  useTallies,
  useTies,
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
 * Everything derived from a group's history: results, ratings, reliability and
 * balances. Computed from the logs by the domain's projection functions.
 */
export function useGroupInsights(groupId: GroupId): GroupInsights {
  const sessions = useSessions(groupId)
  const sessionIds = useMemo(() => sessions.map((session) => session.id), [sessions])
  const allTallies = useTallies(sessionIds)
  const finishedSessionIds = useMemo(
    () => sessions.flatMap((session) => (session.status === 'finished' ? [session.id] : [])),
    [sessions],
  )
  const players = usePlayers()
  const allMatches = useMatches()
  const matches = useMemo(() => {
    const ids = new Set(sessionIds)
    return allMatches.filter(
      (match) =>
        /*
         * Finished only: nothing here counts a match being played, and reading
         * its log would recompute the whole history on every tap of the board.
         */
        match.status === 'finished' &&
        match.context.kind === 'session' &&
        ids.has(match.context.sessionId),
    )
  }, [allMatches, sessionIds])
  const matchIds = useMemo(() => matches.map((match) => match.id), [matches])
  const events = useMatchEvents(matchIds)
  /* For the same reason, presence taps of tonight are not in here. */
  const attendances = useAttendancesOfSessions(finishedSessionIds)
  const memberships = useMemberships(groupId)
  const peerRatings = usePeerRatings(groupId)
  const ledger = useLedger(groupId)
  const attributeChanges = useAttributeChanges(groupId)

  return useMemo(() => {
    const eventsByMatch = groupEventsByMatch(events)
    const tallies = currentTallies(allTallies)
    const records = computeRecords(matches, eventsByMatch, { tallies })
    const finished = new Set(
      sessions.filter((session) => session.status === 'finished').map((session) => session.id),
    )
    const memberIds = new Set(memberships.map((membership) => membership.playerId))
    const ratings = new Map<PlayerId, Rating>()
    const reliability = new Map<PlayerId, number>()
    for (const membership of memberships) {
      const record = records.get(membership.playerId)
      ratings.set(
        membership.playerId,
        computeRating({
          overall: overallOf(
            membership.attributes,
            players.get(membership.playerId)?.position ?? defaultPosition(false),
          ),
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
    /* Members only: the log outlives a membership, and a removed player is not news. */
    function positionOfMember(playerId: PlayerId): Position | undefined {
      return memberIds.has(playerId) ? players.get(playerId)?.position : undefined
    }
    return {
      records,
      ratings,
      overallChanges: lastOverallChanges(attributeChanges, positionOfMember),
      attributeDiffs: lastDiffs(attributeChanges, positionOfMember),
      reliability,
      balances: balances(ledger),
      history: { matches, eventsByMatch, tallies, attendances, finished },
    }
  }, [
    allTallies,
    players,
    matches,
    events,
    sessions,
    memberships,
    peerRatings,
    attendances,
    ledger,
    attributeChanges,
  ])
}

/**
 * Who knows and likes whom in a group. What organizers declared is left out
 * for anyone who may not see it.
 */
export function useBonds(groupId: GroupId, insights: GroupInsights, seesTies: boolean): Bonds {
  const ties = useTies(groupId)
  const memberships = useMemberships(groupId)
  const vouches = useVouches()
  const { history } = insights
  return useMemo(
    () =>
      computeBonds({
        ties: seesTies ? ties : [],
        memberships,
        vouches: vouches.filter((vouch) => vouch.groupId === groupId),
        matches: history.matches,
        eventsByMatch: history.eventsByMatch,
        attendances: history.attendances,
        finishedSessionIds: history.finished,
      }),
    [groupId, seesTies, ties, memberships, vouches, history],
  )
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
export function useRoster(sessionId: SessionId, capacity: number | undefined): Roster {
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
        games:
          (insights.records.get(player.id)?.games ?? 0) +
          untrackedGames(
            player.id,
            insights.history.attendances,
            insights.history.finished,
            insights.history.matches,
          ),
        history: [],
        balance: insights.balances.get(player.id) ?? 0,
      }),
      reliability: reliability ?? null,
    }
  }, [insights, vouches, groupId, player])
}
