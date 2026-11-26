import { z } from 'zod'
import {
  CompetitionId,
  CourtId,
  Instant,
  MatchEventId,
  MatchId,
  PlayerId,
  RefereeId,
  SessionId,
  StageId,
  TeamId,
} from './ids'
import { Lineup, squadOf, startersOf } from './lineup'
import { TeamSheet } from './session'

/** A team as it lined up for one match. Its id is the match's home or away team id. */
export const MatchSide = TeamSheet.omit({ id: true })
export type MatchSide = z.infer<typeof MatchSide>

/** A team as a match remembers it: everything but its id, which the match holds. */
export function sideOf(team: TeamSheet): MatchSide {
  return {
    name: team.name,
    kit: team.kit,
    ...(team.colours === undefined ? {} : { colours: team.colours }),
    lineup: team.lineup,
  }
}

export type Side = 'home' | 'away'
export const sides: readonly Side[] = ['home', 'away']

/** The minute of the match, from 1. */
export const MatchMinute = z.number().int().min(1).max(240).brand<'MatchMinute'>()
export type MatchMinute = z.infer<typeof MatchMinute>

/** The Match is the shared atom that sessions and competitions both produce. */
export const MatchContext = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('session'),
    sessionId: SessionId,
    /** A snapshot: re-mixing the session's teams never changes who played a match. */
    sides: z.object({ home: MatchSide, away: MatchSide }),
  }),
  z.object({
    kind: z.literal('competition'),
    competitionId: CompetitionId,
    stageId: StageId,
    /** 1-based round within the stage. */
    round: z.number().int().positive(),
    /** 0-based group, in a group stage. */
    group: z.number().int().nonnegative().optional(),
    /** 0-based tie within a knockout round. */
    tie: z.number().int().nonnegative().optional(),
    /** 1 or 2, in a two-leg tie. */
    leg: z.union([z.literal(1), z.literal(2)]).optional(),
    /** Which bracket of a double elimination: rounds and ties count within it. */
    bracket: z.enum(['upper', 'lower', 'final']).optional(),
    /**
     * The fixture this game is, when the engine created it: a key from stage,
     * group, round, tie and leg. A game added by hand has none.
     */
    fixture: z.string().min(1).max(200).optional(),
    /** Set aside by the engine when the format changed, so it can come back. */
    shelved: z.literal(true).optional(),
    /** Where it is played, at the competition's venue. Absent: not decided. */
    courtId: CourtId.optional(),
    /** Taken off the schedule, and why. */
    postponed: z.enum(['rain', 'court', 'team', 'other']).optional(),
    refereeId: RefereeId.optional(),
    /**
     * Taken when the match starts: a roster that changes later never changes
     * who played. Absent while the match is still to be played.
     */
    sides: z.object({ home: MatchSide, away: MatchSide }).optional(),
  }),
])
export type MatchContext = z.infer<typeof MatchContext>

export const Match = z.object({
  id: MatchId,
  context: MatchContext,
  homeTeamId: TeamId,
  awayTeamId: TeamId,
  /** `discarded` was recorded by mistake: kept, and counted nowhere. */
  status: z.enum(['scheduled', 'live', 'finished', 'discarded']),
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

/** Absent when nobody knows it: never guessed from when the event was typed in. */
const minute = MatchMinute.optional()

/**
 * What an abandoned game is worth. `pending`: nothing yet. `resume`: it goes
 * back on the schedule and continues from its score. `replay`: it counts for
 * nothing and a new game is played. `stands`: the score counts. `award*`:
 * the W.O. score for that side.
 */
export const AbandonDecision = z.enum([
  'pending',
  'resume',
  'replay',
  'stands',
  'awardHome',
  'awardAway',
])
export type AbandonDecision = z.infer<typeof AbandonDecision>

export const LineupChange = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('swap'), outId: PlayerId, inId: PlayerId }),
  /** Left with nobody to come in: the team plays one short. */
  z.object({ kind: z.literal('out'), outId: PlayerId }),
  /** Came in to an empty place, e.g. someone who arrived late. */
  z.object({ kind: z.literal('in'), inId: PlayerId }),
  /** Two on the pitch trade places, e.g. the goal. */
  z.object({ kind: z.literal('position'), playerId: PlayerId, withId: PlayerId }),
])
export type LineupChange = z.infer<typeof LineupChange>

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
    minute,
    note: z.string().trim().min(1).max(140).optional(),
  }),
  z.object({
    ...eventBase,
    type: z.literal('card'),
    teamId: TeamId,
    playerId: PlayerId,
    card: z.enum(['yellow', 'red']),
    minute,
  }),
  z.object({
    ...eventBase,
    type: z.literal('substitution'),
    teamId: TeamId,
    change: LineupChange,
    minute,
  }),
  /* A fix to who started. The latest stands; substitutions apply on top of it. */
  z.object({ ...eventBase, type: z.literal('lineup'), teamId: TeamId, lineup: Lineup }),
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
  /*
   * A W.O.: who did not come. The competition's rule gives the score, which
   * counts in tables and never in scorers or ratings. Voided like any event.
   */
  z.object({ ...eventBase, type: z.literal('walkover'), absent: z.enum(['home', 'away', 'both']) }),
  /*
   * The game stopped before its end (rain, light, a fight). The latest
   * standing one decides what it is worth: see `AbandonDecision`.
   */
  z.object({ ...eventBase, type: z.literal('abandoned'), decision: AbandonDecision, minute }),
  z.object({ ...eventBase, type: z.literal('confirm'), targetId: MatchEventId }),
  z.object({ ...eventBase, type: z.literal('reject'), targetId: MatchEventId }),
])
export type MatchEvent = z.infer<typeof MatchEvent>
export type GoalEvent = Extract<MatchEvent, { type: 'goal' }>
export type CardEvent = Extract<MatchEvent, { type: 'card' }>
export type SubstitutionEvent = Extract<MatchEvent, { type: 'substitution' }>
export type ClaimEvent = Extract<MatchEvent, { type: 'claim' }>
/** What happens in play, as opposed to events about other events. */
export type PlayEvent = GoalEvent | CardEvent | SubstitutionEvent

export function isPlayEvent(event: MatchEvent): event is PlayEvent {
  return event.type === 'goal' || event.type === 'card' || event.type === 'substitution'
}

function inOrder<Event extends MatchEvent>(events: Event[]): Event[] {
  return events.sort(
    (a, b) => a.at.localeCompare(b.at) || a.seq - b.seq || a.id.localeCompare(b.id),
  )
}

/** Official goals, cards and substitutions that have not been voided, in chronological order. */
export function effectiveEvents(events: readonly MatchEvent[]): PlayEvent[] {
  const official = events.filter((event) => event.status === 'official')
  const voided = new Set(
    official.flatMap((event) => (event.type === 'void' ? [event.targetId] : [])),
  )
  return inOrder(
    official.filter((event): event is PlayEvent => isPlayEvent(event) && !voided.has(event.id)),
  )
}

/**
 * Play as a reader expects it: by minute, with lines of unknown minute after,
 * in the order they were entered.
 */
export function timelineOf(events: readonly MatchEvent[]): PlayEvent[] {
  return effectiveEvents(events).sort((a, b) => {
    const first = a.minute ?? Number.MAX_SAFE_INTEGER
    const second = b.minute ?? Number.MAX_SAFE_INTEGER
    return first - second
  })
}

/** The minute a running match is in. */
export function minuteAt(startedAt: Instant, at: Instant): MatchMinute {
  const elapsed = Math.floor((Date.parse(at) - Date.parse(startedAt)) / 60_000)
  return MatchMinute.parse(Math.min(240, Math.max(1, elapsed + 1)))
}

/*
 * Who was on the pitch. Every reader (stats, claims, the recap, the next match)
 * goes through these projections, and none reads a session's current teams.
 */

/** A side as it started, with corrections applied. `undefined` for competition matches. */
export function sideStart(
  match: Match,
  events: readonly MatchEvent[],
  side: Side,
): TeamSheet | undefined {
  const snapshot = match.context.sides?.[side]
  if (!snapshot) return undefined
  const id = side === 'home' ? match.homeTeamId : match.awayTeamId
  const fix = inOrder(
    events.filter(
      (event) => event.type === 'lineup' && event.teamId === id && event.status === 'official',
    ),
  ).at(-1)
  return { ...snapshot, id, lineup: fix?.type === 'lineup' ? fix.lineup : snapshot.lineup }
}

/** Apply one change. One that no longer makes sense (its cause was undone) changes nothing. */
export function applyChange(lineup: Lineup, change: LineupChange): Lineup {
  const slots = [...lineup.slots]
  switch (change.kind) {
    case 'swap': {
      const place = slots.indexOf(change.outId)
      if (place < 0 || slots.includes(change.inId)) return lineup
      slots[place] = change.inId
      const bench = [...lineup.bench.filter((id) => id !== change.inId), change.outId]
      return { ...lineup, slots, bench }
    }
    case 'out': {
      const place = slots.indexOf(change.outId)
      if (place < 0) return lineup
      slots[place] = null
      return { ...lineup, slots, bench: [...lineup.bench, change.outId] }
    }
    case 'in': {
      const place = slots.indexOf(null)
      if (place < 0 || slots.includes(change.inId)) return lineup
      slots[place] = change.inId
      return { ...lineup, slots, bench: lineup.bench.filter((id) => id !== change.inId) }
    }
    case 'position': {
      const first = slots.indexOf(change.playerId)
      const second = slots.indexOf(change.withId)
      if (first < 0 || second < 0) return lineup
      slots[first] = change.withId
      slots[second] = change.playerId
      return { ...lineup, slots }
    }
  }
}

/** A side after every substitution so far. */
export function sideNow(
  match: Match,
  events: readonly MatchEvent[],
  side: Side,
): TeamSheet | undefined {
  const start = sideStart(match, events, side)
  if (!start) return undefined
  let { lineup } = start
  for (const event of effectiveEvents(events)) {
    if (event.type === 'substitution' && event.teamId === start.id) {
      lineup = applyChange(lineup, event.change)
    }
  }
  return { ...start, lineup }
}

export type Participants = Record<Side, readonly PlayerId[]>

/**
 * Who played. Until someone logs a substitution a side's whole squad played
 * (rolling substitutions that nobody wrote down); once they are logged, only
 * the starters and whoever came in. `rosters` answers for competition teams.
 */
export function participantsOf(
  match: Match,
  events: readonly MatchEvent[],
  rosters?: ReadonlyMap<TeamId, readonly PlayerId[]>,
): Participants {
  const play = effectiveEvents(events)
  function played(side: Side): readonly PlayerId[] {
    const teamId = side === 'home' ? match.homeTeamId : match.awayTeamId
    const start = sideStart(match, events, side)
    if (!start) return rosters?.get(teamId) ?? []
    const squad = squadOf(start.lineup)
    const entered: PlayerId[] = []
    let tracked = false
    for (const event of play) {
      if (event.teamId !== teamId) continue
      if (event.type === 'substitution' && event.change.kind !== 'position') {
        tracked = true
        if (event.change.kind !== 'out') entered.push(event.change.inId)
      }
    }
    if (!tracked) return squad
    /* A reserve who scored was on the pitch, whatever the substitutions say. */
    for (const event of play) {
      if (event.teamId !== teamId || event.type === 'substitution') continue
      const who = event.type === 'goal' ? event.scorerId : event.playerId
      if (who !== undefined && squad.includes(who)) entered.push(who)
    }
    return [...new Set([...startersOf(start.lineup), ...entered])]
  }
  return { home: played('home'), away: played('away') }
}

/**
 * Whether someone may say a score-only goal was theirs: they played for that
 * side or, when the match was logged as score only with no lineup, were at the
 * session.
 */
export function mayClaim(input: {
  playerId: PlayerId
  scoringSide: readonly PlayerId[]
  atSession: boolean
}): boolean {
  return input.scoringSide.length === 0
    ? input.atSession
    : input.scoringSide.includes(input.playerId)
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

/** Who can vouch for a claim: both sides or, with no lineup logged, everyone at the session. */
export function claimWitnesses(
  played: Participants,
  atSession: readonly PlayerId[],
): readonly PlayerId[] {
  const onPitch = [...played.home, ...played.away]
  return onPitch.length > 0 ? onPitch : atSession
}

/**
 * Who may settle a claim. The claimant never confirms their own goal; anyone
 * else who was on the pitch in that match may confirm it; only whoever operates
 * the board may reject it, or confirm it without having played.
 */
export function claimPermissions(input: {
  claim: Pick<ClaimEvent, 'playerId'>
  /** Everyone who played in either side of the match the goal belongs to. */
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
