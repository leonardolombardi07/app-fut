import {
  balances,
  can,
  computeBonds,
  computeRating,
  computeRecords,
  currentTallies,
  lastDiffs,
  lastOverallChanges,
  overallOf,
  peerScoresOf,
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
  type ResourceName,
  type Rating,
  type Roster,
  type SessionId,
  type SessionTally,
  type Standing,
  type TrustProfile,
} from '@repo/domain'
import { useMemo, useSyncExternalStore } from 'react'
import { collections } from './collections'
import { usePickedGroupId } from './current-group'
import { useReady } from './ready'
import { useAttendances, useMemberships, useMembershipsOf, useTies, useVouches } from './queries'
import { sameValue } from './same-value'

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

/** The resources the insights are derived from: a screen that shows them waits for these. */
export const insightsReads = [
  'sessions',
  'tallies',
  'players',
  'matches',
  'matchEvents',
  'attendances',
  'memberships',
  'reviews',
  'ledger',
  'attributeChanges',
] as const satisfies readonly ResourceName[]

/** What the last derivation read, to tell which changes reach it. */
type Scope = {
  sessionIds: ReadonlySet<SessionId>
  finished: ReadonlySet<SessionId>
  matchIds: ReadonlySet<MatchId>
  memberIds: ReadonlySet<PlayerId>
}

/** One group's insights, shared by every screen, panel and menu that reads them. */
type Shared = {
  /** `undefined` once a change reached what it was derived from. */
  value: GroupInsights | undefined
  scope: Scope
  listeners: Set<() => void>
  subscribe: (listener: () => void) => () => void
  read: () => GroupInsights
}

const shared = new Map<GroupId, Shared>()

/** Derive a group's insights from the rows held now, with the scope they were read in. */
function derive(groupId: GroupId): { value: GroupInsights; scope: Scope } {
  const all = collections()
  const sessions = all.sessions.toArray.filter((session) => session.groupId === groupId)
  const sessionIds = new Set(sessions.map((session) => session.id))
  const finished = new Set(
    sessions.flatMap((session) => (session.status === 'finished' ? [session.id] : [])),
  )
  const players = new Map(all.players.toArray.map((player) => [player.id, player]))
  /*
   * Finished only: nothing here counts a match being played, and reading its
   * log would recompute the whole history on every tap of the board.
   */
  const matches = all.matches.toArray.filter(
    (match) =>
      match.status === 'finished' &&
      match.context.kind === 'session' &&
      sessionIds.has(match.context.sessionId),
  )
  const matchIds = new Set(matches.map((match) => match.id))
  const eventsByMatch = groupEventsByMatch(
    all.matchEvents.toArray.filter((event) => matchIds.has(event.matchId)),
  )
  const tallies = currentTallies(
    all.tallies.toArray.filter((tally) => sessionIds.has(tally.sessionId)),
  )
  /* For the same reason, presence taps of tonight are not in here. */
  const attendances = all.attendances.toArray.filter((attendance) =>
    finished.has(attendance.sessionId),
  )
  const memberships = all.memberships.toArray.filter((membership) => membership.groupId === groupId)
  const reviews = all.reviews.toArray.filter((review) => review.groupId === groupId)
  const ledger = all.ledger.toArray.filter((entry) => entry.groupId === groupId)
  const attributeChanges = all.attributeChanges.toArray.filter(
    (change) => change.groupId === groupId,
  )

  const records = computeRecords(matches, eventsByMatch, { tallies })
  const memberIds = new Set(memberships.map((membership) => membership.playerId))
  const ratings = new Map<PlayerId, Rating>()
  const reliability = new Map<PlayerId, number>()
  for (const membership of memberships) {
    const record = records.get(membership.playerId)
    ratings.set(
      membership.playerId,
      computeRating({
        /* No position is read as an all-round outfield player, never as an assumed one. */
        overall: overallOf(membership.attributes, players.get(membership.playerId)?.position),
        peerScores: peerScoresOf(
          reviews.filter((review) => review.playerId === membership.playerId),
        ),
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
    value: {
      records,
      ratings,
      overallChanges: lastOverallChanges(attributeChanges, positionOfMember),
      attributeDiffs: lastDiffs(attributeChanges, positionOfMember),
      reliability,
      balances: balances(ledger),
      history: { matches, eventsByMatch, tallies, attendances, finished },
    },
    scope: { sessionIds, finished, matchIds, memberIds },
  }
}

/** Whether a changed row is one the group's insights were, or would be, derived from. */
function reaches(groupId: GroupId, scope: Scope) {
  return {
    sessions: (row: { groupId: GroupId }) => row.groupId === groupId,
    tallies: (row: { sessionId: SessionId }) => scope.sessionIds.has(row.sessionId),
    players: (row: { id: PlayerId }) => scope.memberIds.has(row.id),
    /* A match counts once it is finished: until then its status and clock change often. */
    matches: (row: Match) =>
      scope.matchIds.has(row.id) ||
      (row.status === 'finished' &&
        row.context.kind === 'session' &&
        scope.sessionIds.has(row.context.sessionId)),
    matchEvents: (row: { matchId: MatchId }) => scope.matchIds.has(row.matchId),
    attendances: (row: { sessionId: SessionId }) => scope.finished.has(row.sessionId),
    ofGroup: (row: { groupId: GroupId }) => row.groupId === groupId,
  }
}

function anyReaches<Row>(
  changes: readonly { value: Row; previousValue?: Row }[],
  test: (row: Row) => boolean,
): boolean {
  return changes.some(
    (change) =>
      test(change.value) || (change.previousValue !== undefined && test(change.previousValue)),
  )
}

/**
 * The group's shared insights. Created on first read and kept for the page's
 * life: a handful of groups at most. It listens to the collections from the
 * start, so no change is missed between a first render and its subscription.
 */
function sharedInsights(groupId: GroupId): Shared {
  const known = shared.get(groupId)
  if (known) return known
  const first = derive(groupId)
  const entry: Shared = {
    value: first.value,
    scope: first.scope,
    listeners: new Set(),
    subscribe(listener) {
      entry.listeners.add(listener)
      return function unsubscribe() {
        entry.listeners.delete(listener)
      }
    },
    read() {
      if (entry.value) return entry.value
      const next = derive(groupId)
      entry.value = next.value
      entry.scope = next.scope
      return next.value
    },
  }
  function changed(reached: boolean) {
    if (!reached || entry.value === undefined) return
    entry.value = undefined
    for (const listener of entry.listeners) listener()
  }
  const all = collections()
  /*
   * Read from the collections themselves, not from live queries: the scope a
   * change is judged by (the group's finished matches) depends on the rows,
   * and one listener per collection serves every reader of the group.
   */
  all.sessions.subscribeChanges((changes) => {
    changed(anyReaches(changes, reaches(groupId, entry.scope).sessions))
  })
  all.tallies.subscribeChanges((changes) => {
    changed(anyReaches(changes, reaches(groupId, entry.scope).tallies))
  })
  all.players.subscribeChanges((changes) => {
    changed(anyReaches(changes, reaches(groupId, entry.scope).players))
  })
  all.matches.subscribeChanges((changes) => {
    changed(anyReaches(changes, reaches(groupId, entry.scope).matches))
  })
  all.matchEvents.subscribeChanges((changes) => {
    changed(anyReaches(changes, reaches(groupId, entry.scope).matchEvents))
  })
  all.attendances.subscribeChanges((changes) => {
    changed(anyReaches(changes, reaches(groupId, entry.scope).attendances))
  })
  all.memberships.subscribeChanges((changes) => {
    changed(anyReaches(changes, reaches(groupId, entry.scope).ofGroup))
  })
  all.reviews.subscribeChanges((changes) => {
    changed(anyReaches(changes, reaches(groupId, entry.scope).ofGroup))
  })
  all.ledger.subscribeChanges((changes) => {
    changed(anyReaches(changes, reaches(groupId, entry.scope).ofGroup))
  })
  all.attributeChanges.subscribeChanges((changes) => {
    changed(anyReaches(changes, reaches(groupId, entry.scope).ofGroup))
  })
  shared.set(groupId, entry)
  return entry
}

/**
 * Derives a group's insights ahead of their first reader, e.g. when the
 * pointer rests on a player who will open beside the screen. Does nothing
 * until what they are derived from has arrived.
 */
export function primeGroupInsights(groupId: GroupId): void {
  const all = collections()
  if (insightsReads.every((name) => all[name].isReady())) sharedInsights(groupId).read()
}

/**
 * Everything derived from a group's history: results, ratings, reliability and
 * balances. Computed from the logs by the domain's projection functions, once
 * per change to the group's history, and shared by every caller: a screen and
 * the player opened beside it read the same object.
 */
export function useGroupInsights(groupId: GroupId): GroupInsights {
  useReady(...insightsReads)
  const entry = sharedInsights(groupId)
  return useSyncExternalStore(entry.subscribe, entry.read, entry.read)
}

/** What bonds were derived from: the shared history by identity, the rest by value. */
type BondsInput = Parameters<typeof computeBonds>[0] & { history: GroupHistory }

/**
 * The last bonds derived, whoever asked. Every screen of a pelada reads them
 * (`useSessionDay`), and each mounts its own hook: without this, each tab
 * opened derived the group's whole history again.
 */
const keptBonds: { input: BondsInput; bonds: Bonds }[] = []

function sameBondsInput(a: BondsInput, b: BondsInput): boolean {
  return (
    a.history === b.history &&
    sameValue(a.ties, b.ties) &&
    sameValue(a.memberships, b.memberships) &&
    sameValue(a.vouches, b.vouches)
  )
}

function sharedBonds(input: BondsInput): Bonds {
  const index = keptBonds.findIndex((entry) => sameBondsInput(entry.input, input))
  const hit = keptBonds[index]
  if (hit) {
    keptBonds.splice(index, 1)
    keptBonds.unshift(hit)
    return hit.bonds
  }
  const bonds = computeBonds(input)
  keptBonds.unshift({ input, bonds })
  keptBonds.length = Math.min(keptBonds.length, 4)
  return bonds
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
      sharedBonds({
        history,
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
