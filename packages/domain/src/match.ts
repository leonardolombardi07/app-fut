import { z } from 'zod'
import { CompetitionId, Instant, MatchEventId, MatchId, PlayerId, SessionId, TeamId } from './ids'

/** The Match is the shared atom that sessions and competitions both produce. */
export const MatchContext = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('session'), sessionId: SessionId }),
  z.object({
    kind: z.literal('competition'),
    competitionId: CompetitionId,
    /** 1-based round within the stage. */
    round: z.number().int().positive(),
    /** 0-based position within the round, for knockout brackets. */
    slot: z.number().int().nonnegative().optional(),
  }),
])
export type MatchContext = z.infer<typeof MatchContext>

export const Match = z.object({
  id: MatchId,
  context: MatchContext,
  homeTeamId: TeamId,
  awayTeamId: TeamId,
  status: z.enum(['scheduled', 'live', 'finished']),
  scheduledAt: Instant.optional(),
  startedAt: Instant.optional(),
  endedAt: Instant.optional(),
})
export type Match = z.infer<typeof Match>

const eventBase = {
  id: MatchEventId,
  matchId: MatchId,
  at: Instant,
  /**
   * Order of entry within the match, assigned by the device that logged it.
   * Breaks ties between events with the same timestamp (fast taps, skewed clocks).
   */
  seq: z.number().int().nonnegative(),
  recordedBy: PlayerId,
  /** Who produced the event; the admin decides which sources a context accepts. */
  source: z.enum(['admin', 'scorekeeper', 'claim']),
  status: z.enum(['official', 'pending', 'rejected']),
}

/**
 * The match log is append-only. An edit is a new event: `void` cancels an
 * earlier one. Scores and stats are projections over the log, never stored.
 * A new stat type is a new member of this union.
 */
export const MatchEvent = z.discriminatedUnion('type', [
  z.object({
    ...eventBase,
    type: z.literal('goal'),
    teamId: TeamId,
    scorerId: PlayerId.optional(),
    assistId: PlayerId.optional(),
  }),
  z.object({
    ...eventBase,
    type: z.literal('card'),
    teamId: TeamId,
    playerId: PlayerId,
    card: z.enum(['yellow', 'red']),
  }),
  z.object({ ...eventBase, type: z.literal('void'), targetId: MatchEventId }),
  /*
   * Claims: a player says a score-only goal was theirs. The claim and what
   * happens to it are events of their own, so nothing is ever edited: a claim is
   * pending until a `confirm` or a `reject` that targets it is appended.
   */
  z.object({
    ...eventBase,
    type: z.literal('claim'),
    /** The score-only goal being claimed. */
    targetId: MatchEventId,
    playerId: PlayerId,
  }),
  /* Knockout only: who goes through after a draw (penalties). It does not change the score. */
  z.object({ ...eventBase, type: z.literal('decider'), teamId: TeamId }),
  z.object({ ...eventBase, type: z.literal('confirm'), targetId: MatchEventId }),
  z.object({ ...eventBase, type: z.literal('reject'), targetId: MatchEventId }),
])
export type MatchEvent = z.infer<typeof MatchEvent>
export type GoalEvent = Extract<MatchEvent, { type: 'goal' }>
export type CardEvent = Extract<MatchEvent, { type: 'card' }>
export type ClaimEvent = Extract<MatchEvent, { type: 'claim' }>
/** What happens in play, as opposed to events about other events. */
export type PlayEvent = GoalEvent | CardEvent

function inOrder<Event extends MatchEvent>(events: Event[]): Event[] {
  return events.sort(
    (a, b) => a.at.localeCompare(b.at) || a.seq - b.seq || a.id.localeCompare(b.id),
  )
}

/** Official goals and cards that have not been voided, in chronological order. */
export function effectiveEvents(events: readonly MatchEvent[]): PlayEvent[] {
  const official = events.filter((event) => event.status === 'official')
  const voided = new Set(
    official.flatMap((event) => (event.type === 'void' ? [event.targetId] : [])),
  )
  return inOrder(
    official.filter(
      (event): event is PlayEvent =>
        (event.type === 'goal' || event.type === 'card') && !voided.has(event.id),
    ),
  )
}

export type ClaimState = 'pending' | 'confirmed' | 'rejected'

export type Claim = { event: ClaimEvent; state: ClaimState }

/**
 * Every claim on goals that still stand, with its state. A rejection wins over
 * a confirmation, so an admin's "no" settles a disputed claim.
 */
export function claimsOf(events: readonly MatchEvent[]): Claim[] {
  const standing = new Set(effectiveEvents(events).map((event) => event.id))
  const confirmed = new Set<MatchEventId>()
  const rejected = new Set<MatchEventId>()
  for (const event of events) {
    if (event.type === 'confirm') confirmed.add(event.targetId)
    if (event.type === 'reject') rejected.add(event.targetId)
  }
  return inOrder(
    events.filter(
      (event): event is ClaimEvent => event.type === 'claim' && standing.has(event.targetId),
    ),
  ).map((event) => ({
    event,
    state: rejected.has(event.id) ? 'rejected' : confirmed.has(event.id) ? 'confirmed' : 'pending',
  }))
}

/** Goals that stand, with the scorer filled in from a confirmed claim where there was none. */
export function creditedGoals(events: readonly MatchEvent[]): GoalEvent[] {
  const claimedBy = new Map<MatchEventId, PlayerId>()
  for (const claim of claimsOf(events)) {
    /* The first confirmed claim on a goal stands. */
    if (claim.state === 'confirmed' && !claimedBy.has(claim.event.targetId)) {
      claimedBy.set(claim.event.targetId, claim.event.playerId)
    }
  }
  return effectiveEvents(events)
    .filter((event) => event.type === 'goal')
    .map((goal) => {
      const claimant = claimedBy.get(goal.id)
      return goal.scorerId === undefined && claimant !== undefined
        ? { ...goal, scorerId: claimant }
        : goal
    })
}

/**
 * Who may settle a claim. The claimant never confirms their own goal; anyone
 * else who was on the pitch in that match may confirm it; only whoever operates
 * the board may reject it, or confirm it without having played.
 */
export function claimPermissions(input: {
  claim: Pick<ClaimEvent, 'playerId'>
  /** Everyone in either lineup of the match the goal belongs to. */
  onPitch: readonly PlayerId[]
  playerId: PlayerId
  operatesBoard: boolean
}): { confirm: boolean; reject: boolean } {
  const isClaimant = input.playerId === input.claim.playerId
  const wasThere = input.onPitch.includes(input.playerId)
  return {
    confirm: !isClaimant && (wasThere || input.operatesBoard),
    reject: input.operatesBoard,
  }
}

export type Score = { home: number; away: number }

export function scoreOf(
  match: Pick<Match, 'homeTeamId' | 'awayTeamId'>,
  events: readonly MatchEvent[],
): Score {
  const score: Score = { home: 0, away: 0 }
  for (const event of effectiveEvents(events)) {
    if (event.type !== 'goal') continue
    if (event.teamId === match.homeTeamId) score.home += 1
    else if (event.teamId === match.awayTeamId) score.away += 1
  }
  return score
}

export type Outcome = 'home' | 'away' | 'draw'

export function outcomeOf(score: Score): Outcome {
  if (score.home > score.away) return 'home'
  if (score.away > score.home) return 'away'
  return 'draw'
}

/** The most recent effective event, i.e. what "undo" would cancel. */
export function lastUndoable(events: readonly MatchEvent[]): MatchEvent | undefined {
  return effectiveEvents(events).at(-1)
}

export type PlayerTally = { goals: number; assists: number; yellow: number; red: number }

/** Goals, assists and cards per player over any set of events. */
export function tallyPlayers(events: readonly MatchEvent[]): Map<PlayerId, PlayerTally> {
  const tallies = new Map<PlayerId, PlayerTally>()
  function tallyFor(playerId: PlayerId): PlayerTally {
    let tally = tallies.get(playerId)
    if (!tally) {
      tally = { goals: 0, assists: 0, yellow: 0, red: 0 }
      tallies.set(playerId, tally)
    }
    return tally
  }
  for (const goal of creditedGoals(events)) {
    if (goal.scorerId) tallyFor(goal.scorerId).goals += 1
    if (goal.assistId) tallyFor(goal.assistId).assists += 1
  }
  for (const event of effectiveEvents(events)) {
    if (event.type === 'card') tallyFor(event.playerId)[event.card] += 1
  }
  return tallies
}

/** How much detail a match carries, so rankings can weigh by data quality. */
export type DataQuality = 'none' | 'resultOnly' | 'partial' | 'full'

export function dataQualityOf(events: readonly MatchEvent[]): DataQuality {
  const goals = creditedGoals(events)
  if (goals.length === 0) return 'none'
  const withScorer = goals.filter((goal) => goal.scorerId !== undefined).length
  if (withScorer === 0) return 'resultOnly'
  return withScorer === goals.length ? 'full' : 'partial'
}
