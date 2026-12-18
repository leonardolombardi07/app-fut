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
import { Formation, Lineup, Spot, outfieldCount, squadOf, startersOf } from './lineup'
import { Markdown } from './markdown'
import { MatchPlace } from './place'
import { GoalTarget } from './rotation-rules'
import { TeamSheet, maxReinforcements } from './session'
import { TeamSize } from './team-size'

/** A team as it lined up for one match. Its id is the match's home or away team id. */
export const MatchSide = TeamSheet.omit({ id: true }).extend({
  /**
   * The team's place among its teams when it played (`team-label.ts`), kept
   * only when it had no name, so the past keeps its label. Absent with a name.
   */
  ordinal: z.number().int().min(1).max(999).optional(),
})
export type MatchSide = z.infer<typeof MatchSide>

/**
 * A team as a match remembers it: everything but its id, which the match
 * holds. `ordinal` is its place now (`competitionTeamOrdinal`,
 * `sessionTeamOrdinal`), kept when it has no name.
 */
export function sideOf(team: TeamSheet, ordinal: number): MatchSide {
  return {
    ...(team.name === undefined ? { ordinal } : { name: team.name }),
    ...(team.colours === undefined ? {} : { colours: team.colours }),
    ...(team.avatar === undefined ? {} : { avatar: team.avatar }),
    lineup: team.lineup,
    /* A reforco for the whole day or championship plays every match as one. */
    ...(team.reinforcements === undefined ? {} : { reinforcements: team.reinforcements }),
  }
}

/**
 * Reforcos asked for one championship game before it starts, by side: part
 * of the game's plan, and added to its sides when it kicks off.
 */
export const MatchReinforcements = z.object({
  home: z.array(PlayerId).max(maxReinforcements),
  away: z.array(PlayerId).max(maxReinforcements),
})
export type MatchReinforcements = z.infer<typeof MatchReinforcements>

/** A shared goalkeeper named for each goal of one game (`MatchPlan.keepers`). */
export const MatchKeepers = z
  .object({ home: PlayerId.optional(), away: PlayerId.optional() })
  .refine((keepers) => keepers.home === undefined || keepers.home !== keepers.away, {
    message: 'A goalkeeper keeps one goal',
  })
export type MatchKeepers = z.infer<typeof MatchKeepers>

export type Side = 'home' | 'away'
export const sides: readonly Side[] = ['home', 'away']

/** The minute of the match, from 1. */
export const MatchMinute = z.number().int().min(1).max(240).brand<'MatchMinute'>()
export type MatchMinute = z.infer<typeof MatchMinute>

/** The Match is the shared atom that sessions and competitions both produce. */
const MatchContext = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('session'),
    sessionId: SessionId,
    /**
     * Where it was played, stamped when it starts or is recorded, so a later
     * change of the session's default never moves a past match. Absent: at the
     * session's default (`placeOfMatch`).
     */
    place: MatchPlace.optional(),
    /**
     * The number of goals it is played to, stamped from the day's rules when
     * it starts (the first match's own number for the day's first) and
     * changed for this match alone by `setMatchGoalLimit`. A later change of
     * the rules never moves it. Absent: no goal limit, as for every match
     * recorded afterwards and every match from before the rule existed.
     */
    goalLimit: GoalTarget.optional(),
    /**
     * How many players a side it was played with, stamped when it starts or
     * is entered (`matchTeamSize`, C30.1): the day's size on the day's own
     * court, else its court's. Learned in release A, so no build strips it;
     * written since release B. Absent: as many as its sides lined up.
     */
    playersPerTeam: TeamSize.optional(),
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
    /** Where it is played; the court names its venue (section 18, "Places"). Absent: not decided. */
    courtId: CourtId.optional(),
    /** Taken off the schedule, and why. */
    postponed: z.enum(['rain', 'court', 'team', 'other']).optional(),
    refereeId: RefereeId.optional(),
    /**
     * Reforcos asked for this game alone, while it is still ahead (plan, through
     * `planMatches`). At kick-off they join the side (an empty place first, else
     * the bench), marked. Absent: none.
     */
    reinforcements: MatchReinforcements.optional(),
    /** The championship's goalkeepers named for this game's goals, while it is ahead. Absent: the default. */
    keepers: MatchKeepers.optional(),
    /**
     * Taken when the match starts: a roster that changes later never changes
     * who played. Absent while the match is still to be played.
     */
    sides: z.object({ home: MatchSide, away: MatchSide }).optional(),
  }),
])
type MatchContext = z.infer<typeof MatchContext>

export const Match = z.object({
  id: MatchId,
  context: MatchContext,
  homeTeamId: TeamId,
  awayTeamId: TeamId,
  /** `discarded` was recorded by mistake: kept, and counted nowhere. */
  status: z.enum(['scheduled', 'live', 'finished', 'discarded']),
  /**
   * When it is meant to start. A championship game's is its plan's (`planMatches`);
   * one started with none takes its start (`startMatch`).
   */
  scheduledAt: Instant.optional(),
  /** When it is meant to end. Absent: not said, the usual for a pelada match. */
  scheduledEndAt: Instant.optional(),
  /** When it really started: stamped by the clock, corrected by `setMatchTimes`. */
  startedAt: Instant.optional(),
  endedAt: Instant.optional(),
})
export type Match = z.infer<typeof Match>

/** The longest a match can last, planned or played: past it, a date was typed wrong. */
const maxMatchHours = 4

/**
 * When a match is meant to be and when it really was, as one value, so the
 * four are compared and set together (`setMatchTimes`). `null` is not known.
 */
export const MatchTimes = z
  .object({
    scheduledAt: Instant.nullable(),
    scheduledEndAt: Instant.nullable(),
    startedAt: Instant.nullable(),
    endedAt: Instant.nullable(),
  })
  .superRefine((times, context) => {
    const problem = matchTimesProblem(times)
    if (problem !== undefined) context.addIssue({ code: 'custom', message: problem })
  })
export type MatchTimes = z.infer<typeof MatchTimes>

export type MatchTimesProblem = 'endBeforeStart' | 'tooLong' | 'endWithoutStart'

/** What is wrong with a match's times: an end with no start, before its start, or too far after. */
export function matchTimesProblem(times: {
  scheduledAt: string | null
  scheduledEndAt: string | null
  startedAt: string | null
  endedAt: string | null
}): MatchTimesProblem | undefined {
  if (times.scheduledEndAt !== null && times.scheduledAt === null) return 'endWithoutStart'
  if (times.endedAt !== null && times.startedAt === null) return 'endWithoutStart'
  const spans: [string | null, string | null][] = [
    [times.scheduledAt, times.scheduledEndAt],
    [times.startedAt, times.endedAt],
  ]
  for (const [start, end] of spans) {
    if (start === null || end === null) continue
    const length = Date.parse(end) - Date.parse(start)
    if (length <= 0) return 'endBeforeStart'
    if (length > maxMatchHours * 3_600_000) return 'tooLong'
  }
  return undefined
}

/**
 * Whether a championship game's date is its start: it was started with none, or
 * postponed (`startMatch`). Its plan then says nothing the start does not.
 */
export function datedAtStart(match: Pick<Match, 'context' | 'scheduledAt' | 'startedAt'>): boolean {
  return (
    match.context.kind === 'competition' &&
    match.scheduledAt !== undefined &&
    match.scheduledAt === match.startedAt
  )
}

/** A match's times as the value `setMatchTimes` compares and sets. */
export function matchTimesOf(match: Match): MatchTimes {
  return {
    scheduledAt: match.scheduledAt ?? null,
    scheduledEndAt: match.scheduledEndAt ?? null,
    startedAt: match.startedAt ?? null,
    endedAt: match.endedAt ?? null,
  }
}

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
  /** Who produced the event. */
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

/**
 * Whoever comes in is not of this side's team at that moment (its board team
 * in a pelada, its roster in a championship): a reforco of this match. Stamped
 * once by whoever logs it and never re-read from the teams, so the past does
 * not read the present. Absent: one of the team's own.
 */
const reinforcement = z.boolean().optional()

/**
 * A change to a side while its match is played, carried by a `substitution`
 * event and replayed over `sideStart` by `sideNow` (architecture.md section
 * 18, "Teams now and lineups then are different data"). It never touches a session's teams or a championship's roster.
 */
export const LineupChange = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('swap'), outId: PlayerId, inId: PlayerId, reinforcement }),
  /** Left with nobody to come in: the team plays one short. */
  z.object({ kind: z.literal('out'), outId: PlayerId }),
  /** Came in to an empty place, e.g. someone who arrived late. */
  z.object({ kind: z.literal('in'), inId: PlayerId, reinforcement }),
  /** Two on the pitch trade places, e.g. the goal. */
  z.object({ kind: z.literal('position'), playerId: PlayerId, withId: PlayerId }),
  /**
   * The same people on the pitch, arranged anew: a move to an empty place, a
   * new formation, people put freely on the pitch. It holds exactly who is on
   * the pitch when it is logged, else it changes nothing. The bench is not its.
   */
  z.object({
    kind: z.literal('arrange'),
    formation: Formation,
    slots: z.array(PlayerId.nullable()).max(11),
    spots: z.array(Spot).max(11).optional(),
  }),
  /** Joins the side's bench: a late arrival on a side that is full. */
  z.object({ kind: z.literal('join'), inId: PlayerId, reinforcement }),
])
export type LineupChange = z.infer<typeof LineupChange>

/**
 * Whether a change says who played: someone came in or left the pitch. A
 * trade of places, a new arrangement and joining the bench do not, so a side
 * with only those is still read as "the whole squad played".
 */
export function isSubstitution(
  change: LineupChange,
): change is Extract<LineupChange, { kind: 'swap' | 'out' | 'in' }> {
  return change.kind === 'swap' || change.kind === 'out' || change.kind === 'in'
}

/** Who a change brings to the side, if anyone: onto the pitch or onto its bench. */
export function entrantOf(change: LineupChange): PlayerId | undefined {
  return change.kind === 'swap' || change.kind === 'in' || change.kind === 'join'
    ? change.inId
    : undefined
}

/** Whether two lists hold the same people, in any order. */
function samePeople(a: readonly PlayerId[], b: readonly PlayerId[]): boolean {
  return a.length === b.length && new Set(a).size === a.length && a.every((id) => b.includes(id))
}

/**
 * Card colours. Yellow and red are the game's; groups add their own, such as a
 * blue card for a few minutes off. Only yellow and red feed suspensions and a
 * championship's discipline (`suspensionsOf`, tiebreakers).
 */
export const CardColour = z.enum(['yellow', 'red', 'blue', 'green', 'white'])
export type CardColour = z.infer<typeof CardColour>
export const cardColours: readonly CardColour[] = CardColour.options

/**
 * What else happened, worth a line in the match: told for the story, counted
 * in no score, scorer list or rating.
 * - `chance`: a clear chance missed; `woodwork`: hit the post or the bar.
 * - `save`: a keeper's save; `penaltyMissed`: missed or saved from the spot.
 * - `foul`, `injury`, `skill` (a caneta, a chapeu), `highlight` (a moment to
 *   remember) and `comment` (anything, with no team needed).
 * - `time`: a mark in the match's time (kickoff, the break, the second half,
 *   the final whistle), told in its description.
 */
export const MomentKind = z.enum([
  'chance',
  'save',
  'woodwork',
  'penaltyMissed',
  'foul',
  'injury',
  'skill',
  'highlight',
  'comment',
  'time',
])
export type MomentKind = z.infer<typeof MomentKind>
export const momentKinds: readonly MomentKind[] = MomentKind.options

const gameKinds: ReadonlySet<MomentKind> = new Set<MomentKind>(['comment', 'time'])

/**
 * Whether a kind of moment is about the game itself and no one in it: it is
 * never counted in a team's numbers nor listed beside a player.
 */
export function isAboutTheGame(kind: MomentKind): boolean {
  return gameKinds.has(kind)
}

/** The most players one moment names. */
export const maxMomentPlayers = 6

/**
 * Who a moment is about, the protagonist first: who saved, who missed, who was
 * fouled or hurt. The rest took part (the shooter whose shot was saved).
 */
export const MomentPlayers = z
  .array(PlayerId)
  .max(maxMomentPlayers)
  .refine((ids) => new Set(ids).size === ids.length, 'A player is named once')

/** Markdown that tells the line (architecture.md, section 23). Media point at lines, never the reverse (section 24). */
const description = Markdown.optional()

/*
 * What each line of play says, apart from its identity and order. The log's
 * rows and the commands that write or edit them share these shapes.
 */
const goalContent = {
  type: z.literal('goal'),
  /** The team that scored. */
  teamId: TeamId,
  scorerId: PlayerId.optional(),
  assistId: PlayerId.optional(),
  /** Scored from the spot. */
  penalty: z.literal(true).optional(),
  /** Scored in extra time. Read only while a `period` line stands (`extraTimeOf`). */
  extraTime: z.literal(true).optional(),
  minute,
  description,
}

/*
 * A goal into one's own net. `teamId` is the team of whoever put it in, as on
 * every line about a player; the goal counts for the other side
 * (`scoringTeamOf`). Nobody is credited with it, so it is never claimed.
 */
const ownGoalContent = {
  type: z.literal('ownGoal'),
  teamId: TeamId,
  playerId: PlayerId.optional(),
  /** Put in during extra time, as a goal's `extraTime`. */
  extraTime: z.literal(true).optional(),
  minute,
  description,
}

const cardContent = {
  type: z.literal('card'),
  teamId: TeamId,
  playerId: PlayerId,
  card: CardColour,
  minute,
  description,
}

/*
 * Commentary. `teamId` is the protagonist's team, absent for a line about the
 * game itself (a comment); `players` may cross both sides.
 */
const momentContent = {
  type: z.literal('moment'),
  kind: MomentKind,
  teamId: TeamId.optional(),
  players: MomentPlayers,
  minute,
  description,
}

/*
 * What settles a level game beyond normal time (architecture.md section 11, "A level game: extra time, shoot-outs, golden goal").
 * None of it is play: extra time is a `period` line, a shoot-out a `shootout`
 * line and its `kick` lines, apart from the score.
 */

/** A kick from the spot, or a run at goal as society football does it. Only the words differ. */
export const ShootoutStyle = z.enum(['penalty', 'running'])
export type ShootoutStyle = z.infer<typeof ShootoutStyle>

/** `saved`: the keeper stopped it. `missed`: wide, over, the post, or nobody said how. */
export const KickOutcome = z.enum(['scored', 'saved', 'missed'])
export type KickOutcome = z.infer<typeof KickOutcome>

/** Kicks each side takes before sudden death: chosen when the shoot-out starts. */
export const minShootoutKicks = 1
export const maxShootoutKicks = 5
/** The most kicks one shoot-out holds: sudden death ends long before. */
export const maxKicks = 60

/** A shoot-out's score as written down afterwards. A shoot-out has a winner. */
export const ShootoutScore = z
  .object({
    home: z.number().int().min(0).max(maxKicks),
    away: z.number().int().min(0).max(maxKicks),
  })
  .refine((score) => score.home !== score.away, 'A shoot-out has a winner')
export type ShootoutScore = z.infer<typeof ShootoutScore>

/** How a game with no shoot-out score was settled: penalties nobody counted, or lots. */
export const DeciderBy = z.enum(['penalties', 'lots'])
export type DeciderBy = z.infer<typeof DeciderBy>

/** What a kick says, apart from its identity and order. */
const kickContent = {
  type: z.literal('kick'),
  /** The `shootout` line it belongs to. */
  shootoutId: MatchEventId,
  /** The kicker's team. */
  teamId: TeamId,
  /** Its place in the shoot-out, from 1, both teams together. */
  order: z.number().int().min(1).max(maxKicks),
  outcome: KickOutcome,
  takerId: PlayerId.optional(),
  /** Who was in goal against it. */
  keeperId: PlayerId.optional(),
}
export const KickContent = z.object(kickContent)
export type KickContent = z.infer<typeof KickContent>

/**
 * A line of play as it can be written again: an edit appends a new version,
 * which may change its kind (a goal that was an own goal after all).
 * Substitutions are taken out and logged again instead: they move people.
 */
export const PlayContent = z.discriminatedUnion('type', [
  z.object(goalContent),
  z.object(ownGoalContent),
  z.object(cardContent),
  z.object(momentContent),
])
export type PlayContent = z.infer<typeof PlayContent>

/**
 * A goal or an own goal entered after the match (`recordMatch`), in the log's
 * own shape and meaning: an own goal's `teamId` is the team of whoever put it
 * in. Strict, so a goal sent half in another shape (an own goal naming a
 * `scorerId`) is refused instead of losing the name.
 */
export const RecordedGoal = z.discriminatedUnion('type', [
  z.strictObject({ eventId: MatchEventId, ...goalContent }),
  z.strictObject({ eventId: MatchEventId, ...ownGoalContent }),
])
export type RecordedGoal = z.infer<typeof RecordedGoal>

/**
 * The match log is append-only. An edit is a new event: `void` cancels an
 * earlier one. Scores and stats are projections over the log, never stored.
 * A new stat type is a new member of this union.
 */
export const MatchEvent = z.discriminatedUnion('type', [
  z.object({ ...eventBase, ...goalContent }),
  z.object({ ...eventBase, ...ownGoalContent }),
  z.object({ ...eventBase, ...cardContent }),
  z.object({
    ...eventBase,
    type: z.literal('substitution'),
    teamId: TeamId,
    change: LineupChange,
    minute,
  }),
  z.object({ ...eventBase, ...momentContent }),
  /*
   * A fix to who started. The latest stands; substitutions apply on top of it.
   * `reinforcements`, when given, says who of it was a reforco in this match
   * alone; absent leaves the side's as they were.
   */
  z.object({
    ...eventBase,
    type: z.literal('lineup'),
    teamId: TeamId,
    lineup: Lineup,
    reinforcements: z.array(PlayerId).max(maxReinforcements).optional(),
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
  /*
   * Who won a level game, when no shoot-out score is known, or by lots. It does
   * not change the score. Absent `by`: `penalties`.
   */
  z.object({
    ...eventBase,
    type: z.literal('decider'),
    teamId: TeamId,
    by: DeciderBy.optional(),
  }),
  /*
   * Extra time began. Goals logged while it stands carry `extraTime`.
   * `goldenGoal`: the first goal ends it. `untracked`: written down afterwards
   * without saying which goals were in it, so the regular-time score is unknown.
   */
  z.object({
    ...eventBase,
    type: z.literal('period'),
    period: z.literal('extraTime'),
    goldenGoal: z.literal(true).optional(),
    untracked: z.literal(true).optional(),
  }),
  /*
   * The running clock stopped (`running` false) or went on (`running` true),
   * live. Not play: it moves only the clock (`clockOf`). A line that repeats
   * the clock's state, as two phones tapping at once write, changes nothing.
   */
  z.object({ ...eventBase, type: z.literal('clock'), running: z.boolean() }),
  /*
   * A shoot-out: the latest standing one is the match's. With `score` it is the
   * result as written down, and it has no kicks. Without, its kicks say it.
   */
  z.object({
    ...eventBase,
    type: z.literal('shootout'),
    /** Absent: `penalty`. */
    style: ShootoutStyle.optional(),
    bestOf: z.number().int().min(minShootoutKicks).max(maxShootoutKicks),
    /** Who kicks first. Absent: not said (the first kick's team). */
    first: TeamId.optional(),
    score: ShootoutScore.optional(),
  }),
  z.object({ ...eventBase, ...kickContent }),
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
export type OwnGoalEvent = Extract<MatchEvent, { type: 'ownGoal' }>
export type CardEvent = Extract<MatchEvent, { type: 'card' }>
export type SubstitutionEvent = Extract<MatchEvent, { type: 'substitution' }>
export type MomentEvent = Extract<MatchEvent, { type: 'moment' }>
export type ClaimEvent = Extract<MatchEvent, { type: 'claim' }>
export type PeriodEvent = Extract<MatchEvent, { type: 'period' }>
export type ClockEvent = Extract<MatchEvent, { type: 'clock' }>
export type ShootoutEvent = Extract<MatchEvent, { type: 'shootout' }>
export type KickEvent = Extract<MatchEvent, { type: 'kick' }>
/** What happens in play, as opposed to events about other events. */
export type PlayEvent = GoalEvent | OwnGoalEvent | CardEvent | SubstitutionEvent | MomentEvent
type PlayType = PlayEvent['type']

const playTypes: ReadonlySet<MatchEvent['type']> = new Set<PlayType>([
  'goal',
  'ownGoal',
  'card',
  'substitution',
  'moment',
])

export function isPlayEvent(event: MatchEvent): event is PlayEvent {
  return playTypes.has(event.type)
}

/** Either kind of goal: what moves the score. */
export type ScoringEvent = GoalEvent | OwnGoalEvent

export function isScoring(event: MatchEvent): event is ScoringEvent {
  return event.type === 'goal' || event.type === 'ownGoal'
}

/**
 * The team a goal counts for: the scorer's, or for an own goal the other
 * side. `undefined` when the team is not in this match.
 */
export function scoringTeamOf(
  match: Pick<Match, 'homeTeamId' | 'awayTeamId'>,
  event: ScoringEvent,
): TeamId | undefined {
  if (event.teamId !== match.homeTeamId && event.teamId !== match.awayTeamId) return undefined
  if (event.type === 'goal') return event.teamId
  return event.teamId === match.homeTeamId ? match.awayTeamId : match.homeTeamId
}

/** The side a goal counts for. */
export function scoringSideOf(
  match: Pick<Match, 'homeTeamId' | 'awayTeamId'>,
  event: ScoringEvent,
): Side | undefined {
  const teamId = scoringTeamOf(match, event)
  if (teamId === undefined) return undefined
  return teamId === match.homeTeamId ? 'home' : 'away'
}

/** Every goal that stands, own goals included, in the order they went in. */
export function scoringEvents(events: readonly MatchEvent[]): ScoringEvent[] {
  return effectiveEvents(events).filter(isScoring)
}

/**
 * Who a line is about on its own team's side: the scorer, whoever put it in
 * their own net, the carded player, a moment's protagonist. A substitution
 * answers nobody: it says who came and went itself.
 */
export function protagonistOf(event: PlayEvent): PlayerId | undefined {
  switch (event.type) {
    case 'goal':
      return event.scorerId
    case 'ownGoal':
    case 'card':
      return event.playerId
    case 'moment':
      return event.teamId === undefined ? undefined : event.players[0]
    case 'substitution':
      return undefined
  }
}

function inOrder<Event extends MatchEvent>(events: Event[]): Event[] {
  return events.sort(
    (a, b) => a.at.localeCompare(b.at) || a.seq - b.seq || a.id.localeCompare(b.id),
  )
}

/** Official play lines (`PlayEvent`) nobody voided, in the order of the log. */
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
 * Official lines of these types that nobody voided, in the order of the log.
 * What the lines beside play (a period, a shoot-out, its kicks, a decider) are read through.
 */
export function standingLines<Type extends MatchEvent['type']>(
  events: readonly MatchEvent[],
  types: readonly Type[],
): Extract<MatchEvent, { type: Type }>[] {
  const official = events.filter((event) => event.status === 'official')
  const voided = new Set(
    official.flatMap((event) => (event.type === 'void' ? [event.targetId] : [])),
  )
  const wanted: ReadonlySet<MatchEvent['type']> = new Set(types)
  return inOrder(
    official.filter(
      (event): event is Extract<MatchEvent, { type: Type }> =>
        wanted.has(event.type) && !voided.has(event.id),
    ),
  )
}

/** The standing extra time, if any: the latest `period` line nobody voided. */
export function extraTimeOf(events: readonly MatchEvent[]): PeriodEvent | undefined {
  return standingLines(events, ['period']).at(-1)
}

/** Whether a goal counts as scored in extra time: flagged, and only while extra time stands. */
export function inExtraTime(event: ScoringEvent, events: readonly MatchEvent[]): boolean {
  return event.extraTime === true && extraTimeOf(events) !== undefined
}

/**
 * Play as a reader expects it: by minute, with lines of unknown minute after,
 * in the order they were entered. While extra time stands, the goals flagged
 * in it come after the rest, each part by minute.
 */
export function timelineOf(events: readonly MatchEvent[]): PlayEvent[] {
  const extra = extraTimeOf(events) !== undefined
  function late(event: PlayEvent): number {
    return extra && isScoring(event) && event.extraTime === true ? 1 : 0
  }
  return effectiveEvents(events).sort((a, b) => {
    const first = a.minute ?? Number.MAX_SAFE_INTEGER
    const second = b.minute ?? Number.MAX_SAFE_INTEGER
    return late(a) - late(b) || first - second
  })
}

/** Minutes between kick-off and the end, when the clock saw both. */
export function timedMinutes(match: Pick<Match, 'startedAt' | 'endedAt'>): number | undefined {
  if (match.startedAt === undefined || match.endedAt === undefined) return undefined
  const minutes = Math.round((Date.parse(match.endedAt) - Date.parse(match.startedAt)) / 60_000)
  return Number.isFinite(minutes) && minutes > 0 ? minutes : undefined
}

/** The clock as the log leaves it at an instant: the time it ran and whether it is stopped. */
export type ClockState = {
  /** Milliseconds the clock ran between `from` and `at`, stopped time left out. */
  runMs: number
  /** Stopped at `at`. */
  paused: boolean
}

/**
 * The clock of a match from `from` (kick-off, or the start of extra time) to
 * `at`: the time between, less every stop (`clock` lines) inside it. A stop
 * still open counts up to `at`; a stop before `from` counts from `from`, so
 * extra time started while stopped begins stopped. The latest line says
 * whether it is stopped, even one stamped a moment after `at`. The domain never reads
 * the clock: `at` is passed in.
 */
export function clockOf(events: readonly MatchEvent[], from: Instant, at: Instant): ClockState {
  const start = Date.parse(from)
  const end = Math.max(start, Date.parse(at))
  let stoppedAt: number | undefined
  let stopped = 0
  for (const line of standingLines(events, ['clock'])) {
    /*
     * A line stamped after `at` (a tick behind the tap, or another phone's
     * clock ahead) still says whether the clock is stopped, at no cost in time.
     */
    const when = Math.min(Date.parse(line.at), end)
    if (!line.running && stoppedAt === undefined) stoppedAt = when
    else if (line.running && stoppedAt !== undefined) {
      stopped += Math.max(0, when - Math.max(stoppedAt, start))
      stoppedAt = undefined
    }
  }
  if (stoppedAt !== undefined) stopped += Math.max(0, end - Math.max(stoppedAt, start))
  return { runMs: Math.max(0, end - start - stopped), paused: stoppedAt !== undefined }
}

/** The minute a running match is in, stopped time left out when its log is given. */
export function minuteAt(
  startedAt: Instant,
  at: Instant,
  events: readonly MatchEvent[] = [],
): MatchMinute {
  const elapsed = Math.floor(clockOf(events, startedAt, at).runMs / 60_000)
  return MatchMinute.parse(Math.min(240, Math.max(1, elapsed + 1)))
}

/*
 * Who was on the pitch. Every reader (stats, claims, the recap, the next match)
 * goes through these projections, and none reads a session's current teams.
 */

/** A match's side with its team's id: a team sheet that remembers the place it had when unnamed. */
export type SideSheet = TeamSheet & Pick<MatchSide, 'ordinal'>

/**
 * A side as it started, with corrections applied: its reforcos too, for this
 * match alone or carried from the team. `undefined` for a championship game
 * that has not started (its sides are copied at kick-off).
 */
export function sideStart(
  match: Match,
  events: readonly MatchEvent[],
  side: Side,
): SideSheet | undefined {
  const snapshot = match.context.sides?.[side]
  if (!snapshot) return undefined
  const id = side === 'home' ? match.homeTeamId : match.awayTeamId
  /* `resetGame` voids the lineup fixes too: the next start begins from the rosters again. */
  const voided = new Set(
    events.flatMap((event) =>
      event.type === 'void' && event.status === 'official' ? [event.targetId] : [],
    ),
  )
  const fix = inOrder(
    events.filter(
      (event) =>
        event.type === 'lineup' &&
        event.teamId === id &&
        event.status === 'official' &&
        !voided.has(event.id),
    ),
  ).at(-1)
  if (fix?.type !== 'lineup') return { ...snapshot, id }
  const sheet: SideSheet = { ...snapshot, id, lineup: fix.lineup }
  if (fix.reinforcements !== undefined) sheet.reinforcements = fix.reinforcements
  return sheet
}

/** Apply one change. One that no longer makes sense (its cause was voided) changes nothing. */
function applyChange(lineup: Lineup, change: LineupChange): Lineup {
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
    case 'arrange': {
      const there = change.slots.flatMap((id) => (id === null ? [] : [id]))
      if (change.slots.length !== 1 + outfieldCount(change.formation)) return lineup
      if (!samePeople(there, startersOf(lineup))) return lineup
      /* Spots are of the arrangement they were drawn on: the old ones go with the old shape. */
      return {
        formation: change.formation,
        slots: [...change.slots],
        bench: lineup.bench,
        ...(change.spots === undefined ? {} : { spots: change.spots }),
      }
    }
    case 'join': {
      if (slots.includes(change.inId) || lineup.bench.includes(change.inId)) return lineup
      return { ...lineup, bench: [...lineup.bench, change.inId] }
    }
  }
}

/**
 * A side after every substitution so far. Whoever came in marked as a reforco
 * joins the side's `reinforcements`, as a loan made at kick-off does.
 */
export function sideNow(
  match: Match,
  events: readonly MatchEvent[],
  side: Side,
): SideSheet | undefined {
  const start = sideStart(match, events, side)
  if (!start) return undefined
  let { lineup } = start
  const lent: PlayerId[] = []
  for (const event of effectiveEvents(events)) {
    if (event.type === 'substitution' && event.teamId === start.id) {
      const { change } = event
      const after = applyChange(lineup, change)
      /* Only a change that took: one whose cause was voided marks nobody. */
      if (after !== lineup && 'reinforcement' in change && change.reinforcement === true) {
        lent.push(change.inId)
      }
      lineup = after
    }
  }
  if (lent.length === 0) return { ...start, lineup }
  return {
    ...start,
    lineup,
    reinforcements: [...new Set([...(start.reinforcements ?? []), ...lent])],
  }
}

/**
 * The arrangements that changed a side's formation: the only ones a match's
 * story tells. A move within the same formation is in the log, not in the story.
 */
export function formationChanges(
  match: Match,
  events: readonly MatchEvent[],
): ReadonlySet<MatchEventId> {
  const told = new Set<MatchEventId>()
  for (const side of ['home', 'away'] as const) {
    const start = sideStart(match, events, side)
    if (!start) continue
    let { lineup } = start
    for (const event of effectiveEvents(events)) {
      if (event.type !== 'substitution' || event.teamId !== start.id) continue
      const after = applyChange(lineup, event.change)
      if (
        event.change.kind === 'arrange' &&
        after !== lineup &&
        after.formation.join('-') !== lineup.formation.join('-')
      ) {
        told.add(event.id)
      }
      lineup = after
    }
  }
  return told
}

export type Participants = Record<Side, readonly PlayerId[]>

/**
 * Who played. Until someone logs a substitution a side's whole squad played
 * (rolling substitutions that nobody wrote down); once they are logged, only
 * the starters and whoever came in. A trade of places and a new arrangement
 * say nothing about who played; someone who joined the bench is squad.
 * `rosters` answers for a side with no snapshot yet (a championship game not started).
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
      if (event.teamId !== teamId || event.type !== 'substitution') continue
      const { change } = event
      if (isSubstitution(change)) {
        tracked = true
        if (change.kind !== 'out') entered.push(change.inId)
      } else if (change.kind === 'join' && !squad.includes(change.inId)) {
        squad.push(change.inId)
      }
    }
    if (!tracked) return squad
    /* A reserve who scored, was carded or saved a shot was on the pitch, whatever the substitutions say. */
    for (const event of play) {
      if (event.teamId !== teamId) continue
      const who = protagonistOf(event)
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

type ClaimState = 'pending' | 'confirmed' | 'rejected'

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

/** The score: every goal for the side it counts for, own goals included. */
export function scoreOf(
  match: Pick<Match, 'homeTeamId' | 'awayTeamId'>,
  events: readonly MatchEvent[],
): Score {
  const score: Score = { home: 0, away: 0 }
  for (const event of scoringEvents(events)) {
    const side = scoringSideOf(match, event)
    if (side !== undefined) score[side] += 1
  }
  return score
}

/** The number a session match is played to. Absent: none, and always for a championship game. */
export function goalLimitOf(match: Pick<Match, 'context'>): GoalTarget | undefined {
  return match.context.kind === 'session' ? match.context.goalLimit : undefined
}

/**
 * The side that reached the match's number of goals, ahead: the match may
 * end. Read from the score, so an own goal counts and an undone goal takes it
 * back. A level score (a target lowered below both) is not reached: the
 * match ends as any level one does. Nothing ends by itself.
 */
export function goalLimitReached(
  match: Pick<Match, 'context' | 'homeTeamId' | 'awayTeamId'>,
  events: readonly MatchEvent[],
): Side | undefined {
  const target = goalLimitOf(match)
  if (target === undefined) return undefined
  const score = scoreOf(match, events)
  if (score.home >= target && score.home > score.away) return 'home'
  if (score.away >= target && score.away > score.home) return 'away'
  return undefined
}

export type Outcome = 'home' | 'away' | 'draw'

export function outcomeOf(score: Score): Outcome {
  if (score.home > score.away) return 'home'
  if (score.away > score.home) return 'away'
  return 'draw'
}

/** The latest standing play line: what the live board's "Desfazer" (`undoLastEvent`) voids. */
export function lastUndoable(events: readonly MatchEvent[]): MatchEvent | undefined {
  return effectiveEvents(events).at(-1)
}

export type CardCounts = Record<CardColour, number>

export function noCards(): CardCounts {
  return { yellow: 0, red: 0, blue: 0, green: 0, white: 0 }
}

/** An own goal is counted apart and never as a goal: nobody is credited with it. */
export type PlayerTally = { goals: number; assists: number; ownGoals: number; cards: CardCounts }

/** Goals, assists, own goals and cards per player over any set of events. */
export function tallyPlayers(events: readonly MatchEvent[]): Map<PlayerId, PlayerTally> {
  const tallies = new Map<PlayerId, PlayerTally>()
  function tallyFor(playerId: PlayerId): PlayerTally {
    let tally = tallies.get(playerId)
    if (!tally) {
      tally = { goals: 0, assists: 0, ownGoals: 0, cards: noCards() }
      tallies.set(playerId, tally)
    }
    return tally
  }
  for (const goal of creditedGoals(events)) {
    if (goal.scorerId) tallyFor(goal.scorerId).goals += 1
    if (goal.assistId) tallyFor(goal.assistId).assists += 1
  }
  for (const event of effectiveEvents(events)) {
    if (event.type === 'card') tallyFor(event.playerId).cards[event.card] += 1
    if (event.type === 'ownGoal' && event.playerId) tallyFor(event.playerId).ownGoals += 1
  }
  return tallies
}

/** How much detail a match's goals carry: how many name who scored. */
export type DataQuality = 'none' | 'resultOnly' | 'partial' | 'full'

/** An own goal is known in full: what happened is the detail, with or without a name. */
export function dataQualityOf(events: readonly MatchEvent[]): DataQuality {
  const goals = creditedGoals(events)
  const own = scoringEvents(events).length - goals.length
  if (goals.length + own === 0) return 'none'
  const known = goals.filter((goal) => goal.scorerId !== undefined).length + own
  if (known === 0) return 'resultOnly'
  return known === goals.length + own ? 'full' : 'partial'
}

/** A moment that names nobody and says nothing tells nothing: it needs one or the other. */
export function momentIsEmpty(content: Pick<MomentEvent, 'players' | 'description'>): boolean {
  return content.players.length === 0 && content.description === undefined
}
