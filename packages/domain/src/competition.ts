import { z } from 'zod'
import { Slug } from './address'
import { GameFormat } from './venue'
import {
  BlackoutId,
  CompetitionId,
  CourtId,
  GroupId,
  Instant,
  PlayerId,
  RefereeId,
  RulingId,
  SeriesId,
  StageId,
  TeamId,
  VenueId,
  ClockTime,
  LocalDateTime,
} from './ids'
import { TeamSize, squadOf } from './lineup'
import { Markdown } from './markdown'
import {
  MatchKeepers,
  MatchReinforcements,
  tallyPlayers,
  type Match,
  type MatchEvent,
} from './match'
import { Centavos } from './money'
import { isKnownTimeZone } from './zoned-time'
import { VenueUses } from './place'
import { BoardTeam, SharedKeepers } from './session'

/*
 * A championship: its teams, an ordered list of stages, and the rulings made
 * about it. Tables, brackets, who enters each stage and which games are due
 * are projections (see championship.ts); only these rows and the games are
 * stored. docs/architecture.md section 11 has the reasoning.
 */

/**
 * A team that lasts the whole competition. It has the shape of a session's
 * team, so it is managed on the same board; its matches snapshot it when they
 * start, so moving someone later never rewrites who played.
 */
export const CompetitionTeam = BoardTeam
export type CompetitionTeam = BoardTeam

/** Everyone registered for a team. */
export function teamRoster(team: CompetitionTeam): PlayerId[] {
  return squadOf(team.lineup)
}

/** At most this many teams: one board, readable on a phone. */
export const maxCompetitionTeams = 32

/** At most this many players signed up for one championship. */
export const maxCompetitionPlayers = 800

/* --------------------------------- Rules ---------------------------------- */

const PointsRule = z.object({
  win: z.number().int().min(0).max(10),
  draw: z.number().int().min(0).max(10),
  loss: z.number().int().min(-5).max(10),
})
type PointsRule = z.infer<typeof PointsRule>

/**
 * What separates teams level on points, in order. Head-to-head is a table of
 * the games among the tied teams only. What is still level after the chain is
 * reported as a tie, never broken by chance.
 */
export const Tiebreaker = z.enum([
  'wins',
  'goalDifference',
  'goalsFor',
  'headToHead',
  'fewerReds',
  'fewerYellows',
  'goalsAgainst',
  /** The points of everyone a team played (Buchholz): what a Swiss table is read by. */
  'opponentsPoints',
])
export type Tiebreaker = z.infer<typeof Tiebreaker>

/** The Brazilian default. */
export const defaultTiebreakers: readonly Tiebreaker[] = [
  'wins',
  'goalDifference',
  'goalsFor',
  'headToHead',
  'fewerReds',
  'fewerYellows',
]

/** The score a W.O. counts as, for the team that came. */
export const WalkoverRule = z.object({
  goals: z.number().int().min(0).max(20),
})
export type WalkoverRule = z.infer<typeof WalkoverRule>

/** How a knockout tie is played and settled when the aggregate is level. */
export const TieRule = z.object({
  legs: z.union([z.literal(1), z.literal(2)]),
  /** `betterPlaced`: the higher seed goes through, as in Brazilian state finals. */
  level: z.enum(['penalties', 'betterPlaced']),
  /**
   * Extra time on the deciding leg, or a golden goal, before `level` applies.
   * Absent: none. It only prepares the screen (`stageDeciderRule`): extra-time
   * goals are in the score whatever the rule says.
   */
  extraTime: z.enum(['full', 'goldenGoal']).optional(),
})
export type TieRule = z.infer<typeof TieRule>

/**
 * A table stage whose level games go to a shoot-out: the points of its winner
 * and its loser, instead of a draw's. The game is still a draw in the table.
 */
const ShootoutPoints = z.object({
  win: z.number().int().min(0).max(10),
  loss: z.number().int().min(0).max(10),
})
type ShootoutPoints = z.infer<typeof ShootoutPoints>

/* --------------------------------- Stages --------------------------------- */

/** Where a stage's teams come from, in order. Concatenated when there are several. */
export const Entry = z.discriminatedUnion('kind', [
  /** The competition's teams, in registration order. */
  z.object({ kind: z.literal('registered') }),
  /** Places `from` to `to` of a league stage's table. */
  z.object({
    kind: z.literal('table'),
    stageId: StageId,
    from: z.number().int().min(1),
    to: z.number().int().min(1),
  }),
  /** These places of every group, place by place: all the 1sts, then all the 2nds. */
  z.object({
    kind: z.literal('groupPlaces'),
    stageId: StageId,
    places: z.array(z.number().int().min(1)).min(1).max(8),
  }),
  /** The best `count` teams that finished at `place` in their group. */
  z.object({
    kind: z.literal('bestOfPlace'),
    stageId: StageId,
    place: z.number().int().min(1),
    count: z.number().int().min(1),
  }),
  /** Who went through the last round of a knockout stage, in tie order. */
  z.object({ kind: z.literal('winners'), stageId: StageId }),
])
export type Entry = z.infer<typeof Entry>

/**
 * The order teams are placed in: as they enter, or shuffled within their pot
 * by a stored number, so a draw is derived again the same way every time.
 */
export const Seeding = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('order') }),
  z.object({ kind: z.literal('draw'), seed: z.number().int().min(0) }),
])
export type Seeding = z.infer<typeof Seeding>

const stageBase = {
  id: StageId,
  name: z.string().trim().min(1).max(40),
  entries: z.array(Entry).min(1).max(4),
  seeding: Seeding,
  walkover: WalkoverRule,
}

const tableRules = {
  points: PointsRule,
  tiebreakers: z.array(Tiebreaker).max(Tiebreaker.options.length),
  /** Absent: a draw is a draw, and a shoot-out recorded on one is shown and worth nothing. */
  shootout: ShootoutPoints.optional(),
}

/** How a group stage pairs: each group alone, or group A against group B, C against D. */
const GroupOpponents = z.enum(['own', 'paired'])
type GroupOpponents = z.infer<typeof GroupOpponents>

export const LeagueStage = z.object({
  ...stageBase,
  ...tableRules,
  kind: z.literal('league'),
  /** 1 is a single round-robin; 2 adds the return games. */
  legs: z.union([z.literal(1), z.literal(2)]),
  /** A league phase: each team plays only this many rounds, as in the Champions League. */
  gamesEach: z.number().int().min(1).max(40).optional(),
})

export const GroupsStage = z.object({
  ...stageBase,
  ...tableRules,
  kind: z.literal('groups'),
  groupCount: z.number().int().min(1).max(16),
  legs: z.union([z.literal(1), z.literal(2)]),
  /** Absent: `own`, each group plays itself. */
  opponents: GroupOpponents.optional(),
})

/**
 * A table whose rounds are paired as they go: teams of similar points who
 * have not met. Round n+1 exists once round n is complete.
 */
export const SwissStage = z.object({
  ...stageBase,
  ...tableRules,
  kind: z.literal('swiss'),
  rounds: z.number().int().min(1).max(31),
})

export const KnockoutStage = z.object({
  ...stageBase,
  kind: z.literal('knockout'),
  tie: TieRule,
  /** The final's own rule, when it differs (a single final after two-leg ties). */
  final: TieRule,
  thirdPlace: z.boolean(),
  /** Play only this many rounds, as a play-off into a later stage does. Absent: to a winner. */
  rounds: z.number().int().min(1).max(6).optional(),
})

/**
 * An upper and a lower bracket: a team is out after its second defeat. The
 * winners of both meet in a grand final, played again when `reset` is on and
 * the lower-bracket team wins the first.
 */
export const DoubleEliminationStage = z.object({
  ...stageBase,
  kind: z.literal('doubleElimination'),
  tie: TieRule,
  final: TieRule,
  reset: z.boolean(),
})

export const Stage = z.discriminatedUnion('kind', [
  LeagueStage,
  GroupsStage,
  SwissStage,
  KnockoutStage,
  DoubleEliminationStage,
])
export type Stage = z.infer<typeof Stage>
export type StageKind = Stage['kind']
export type LeagueStage = z.infer<typeof LeagueStage>
export type GroupsStage = z.infer<typeof GroupsStage>
export type SwissStage = z.infer<typeof SwissStage>
export type KnockoutStage = z.infer<typeof KnockoutStage>
export type DoubleEliminationStage = z.infer<typeof DoubleEliminationStage>
/** Stages read as tables. */
export type TableStage = LeagueStage | GroupsStage | SwissStage
/** Stages read as brackets. */
export type BracketStage = KnockoutStage | DoubleEliminationStage
/** Stages whose games an organizer may add and re-pair by hand. */
export type ManualStage = LeagueStage | GroupsStage

/** Whether a stage is read as a table or as a bracket. */
export function stageShape(stage: Stage): 'table' | 'bracket' {
  switch (stage.kind) {
    case 'league':
    case 'groups':
    case 'swiss':
      return 'table'
    case 'knockout':
    case 'doubleElimination':
      return 'bracket'
  }
}

export function isTableStage(stage: Stage): stage is TableStage {
  return stageShape(stage) === 'table'
}

export function isBracketStage(stage: Stage): stage is BracketStage {
  return stageShape(stage) === 'bracket'
}

/** Whether the engine pairs a stage's games (and may re-pair them), or the organizer may. */
export function isManualStage(stage: Stage): stage is ManualStage {
  switch (stage.kind) {
    case 'league':
    case 'groups':
      return true
    case 'swiss':
    case 'knockout':
    case 'doubleElimination':
      return false
  }
}

/** Why a list of stages cannot run. The screens word each one. */
export type StageProblem =
  | 'empty'
  | 'duplicate'
  | 'laterSource'
  | 'tableSource'
  | 'groupSource'
  | 'winnersSource'
  | 'finalOnly'
  | 'pairedOdd'

/** Why a list of stages cannot run, or `undefined`. */
export function stagesProblem(stages: readonly Stage[]): StageProblem | undefined {
  if (stages.length === 0) return 'empty'
  const ids = new Set<string>()
  for (const stage of stages) {
    if (ids.has(stage.id)) return 'duplicate'
    if (stage.kind === 'groups' && stage.opponents === 'paired' && stage.groupCount % 2 === 1) {
      return 'pairedOdd'
    }
    for (const entry of stage.entries) {
      if (entry.kind === 'registered') continue
      const source = stages.find((row) => row.id === entry.stageId)
      if (!source || !ids.has(source.id)) return 'laterSource'
      if (source.kind === 'doubleElimination') return 'finalOnly'
      switch (entry.kind) {
        case 'table':
          if ((source.kind !== 'league' && source.kind !== 'swiss') || entry.to < entry.from) {
            return 'tableSource'
          }
          break
        case 'groupPlaces':
        case 'bestOfPlace':
          if (source.kind !== 'groups') return 'groupSource'
          break
        case 'winners':
          if (source.kind !== 'knockout') return 'winnersSource'
          break
      }
    }
    ids.add(stage.id)
  }
  return undefined
}

/* -------------------------------- Settings -------------------------------- */

/** When cards keep a player out. `yellows: 0` means yellows never suspend. */
export const Discipline = z.object({
  yellows: z.number().int().min(0).max(10),
  yellowGames: z.number().int().min(1).max(10),
  redGames: z.number().int().min(1).max(10),
})
export type Discipline = z.infer<typeof Discipline>

/** The amateur Brazilian default: three yellows or a red sit out one game. */
const defaultDiscipline: Discipline = { yellows: 3, yellowGames: 1, redGames: 1 }

const Registration = z.object({
  /** After it nobody new joins a roster, unless a `lateEntry` ruling lets them. */
  closesAt: Instant.nullable(),
  /** The most players a roster may have: refused above it. */
  maxPlayers: z.number().int().min(1).max(60).nullable(),
  /** The fewest a roster should have: a warning below it. */
  minPlayers: z.number().int().min(1).max(60).nullable(),
})
type Registration = z.infer<typeof Registration>

const period = {
  id: BlackoutId,
  from: Instant,
  to: Instant,
}

const Blackout = z
  .object({
    ...period,
    /** `null`: every court. */
    courtId: CourtId.nullable(),
    reason: z.string().trim().min(1).max(80).nullable(),
  })
  .refine((row) => row.from < row.to, 'A period ends after it starts')
type Blackout = z.infer<typeof Blackout>

/** A period one team cannot play. */
const TeamAbsence = z
  .object({ ...period, teamId: TeamId })
  .refine((row) => row.from < row.to, 'A period ends after it starts')
type TeamAbsence = z.infer<typeof TeamAbsence>

/** The earliest and latest kick-off a team accepts, in the competition's time zone. */
const TeamHours = z
  .object({ teamId: TeamId, earliest: ClockTime, latest: ClockTime })
  .refine((row) => row.earliest <= row.latest, 'The earliest comes first')
type TeamHours = z.infer<typeof TeamHours>

const Availability = z.object({
  blackouts: z.array(Blackout).max(100),
  absences: z.array(TeamAbsence).max(200),
  hours: z.array(TeamHours).max(maxCompetitionTeams),
})

const Referee = z.object({
  id: RefereeId,
  name: z.string().trim().min(1).max(60),
  /** A team the referee belongs to: refereeing it is a clash. */
  teamId: TeamId.nullable(),
})
type Referee = z.infer<typeof Referee>

/** What an organizer tunes about a competition apart from its teams and stages. */
export const CompetitionSettings = z.object({
  /** How long a game takes on the schedule, breaks included. */
  matchMinutes: z.number().int().min(5).max(180),
  /** Least rest between two games of one team; less is a warning on the schedule. */
  restMinutes: z.number().int().min(0).max(600),
  /** IANA name: the clock the dates, team hours and auto-scheduling are read on. */
  timeZone: z.string().min(3).max(60),
  discipline: Discipline,
  registration: Registration,
  availability: Availability,
  referees: z.array(Referee).max(60),
})
export type CompetitionSettings = z.infer<typeof CompetitionSettings>

export const defaultSettings: CompetitionSettings = {
  matchMinutes: 40,
  restMinutes: 0,
  timeZone: 'America/Sao_Paulo',
  discipline: defaultDiscipline,
  registration: { closesAt: null, maxPlayers: null, minPlayers: null },
  availability: { blackouts: [], absences: [], hours: [] },
  referees: [],
}

/** A competition's place in a series: its season and division (1 is the top). */
const SeriesPlace = z.object({
  seriesId: SeriesId,
  season: z.number().int().min(1).max(999),
  division: z.number().int().min(1).max(10),
})
type SeriesPlace = z.infer<typeof SeriesPlace>

export const Competition = z
  .object({
    id: CompetitionId,
    name: z.string().min(1),
    /** Its own address, `/c/{slug}`, beside `/c/{id}` (`setCompetitionAddress`). Absent: the id alone. */
    slug: Slug.optional(),
    /** Addresses it had: still its own, each leading to it (`formerSlugs` in `address.ts`). */
    formerSlugs: z.array(Slug).optional(),
    /** Present for an internal competition run by one group. */
    groupId: GroupId.optional(),
    /** The main venue. */
    venueId: VenueId.optional(),
    /** More venues the games use, and which courts (section 18, "Places"). Absent: only the main one. */
    places: VenueUses.optional(),
    format: GameFormat,
    /** `finished` once a champion is known; kept in step by the server. */
    status: z.enum(['running', 'finished']),
    /** The preset it was made from, for the screens only. */
    preset: z.string().min(1).max(40).optional(),
    stages: z.array(Stage).min(1).max(6),
    /** In registration order, which is also the first seeding: never re-ordered. */
    teams: z.array(CompetitionTeam).max(maxCompetitionTeams),
    /**
     * Who the organizer signed up, one by one, whether on a team yet or not.
     * Absent on a championship from before sign-ups: its rosters are who plays.
     * Read it through `competitionPlayers`, which adds the rosters.
     */
    players: z.array(PlayerId).max(maxCompetitionPlayers).optional(),
    /**
     * Goalkeepers of the whole championship, on no roster: one goes in each
     * goal per game (`MatchPlan.keepers` names them, else `keepersFor`). Absent: none.
     */
    keepers: SharedKeepers.optional(),
    /** Players on the pitch per team, goalkeeper included. */
    playersPerTeam: TeamSize,
    /**
     * When it starts and when it ends, as the clock at its venue shows them
     * (its time zone). Every game is planned to kick off between them
     * (`competition-dates.ts`).
     */
    startsAt: LocalDateTime,
    endsAt: LocalDateTime,
    ...CompetitionSettings.shape,
    entryFee: Centavos.optional(),
    series: SeriesPlace.optional(),
    /** What the organizers wrote about it, shown in "Sobre o campeonato" (`setCompetitionDescription`). */
    description: Markdown.optional(),
    /**
     * When its champion became known, stamped by the server; gone again if a
     * corrected result leaves it running. The awards' vote counts its days
     * from here (`awardVote`). Absent on one that ended before the stamp
     * existed: its vote has no deadline.
     */
    finishedAt: Instant.optional(),
    /**
     * When the awards' vote closed: an organizer's close (`closeCompetitionVote`),
     * or its days running out, written at that deadline by the request-path
     * close for a group's championship (C30.6). Gone with `finishedAt`.
     */
    voteClosedAt: Instant.optional(),
  })
  .refine(
    (competition) => stagesProblem(competition.stages) === undefined,
    'Stages that cannot run',
  )
  .refine((competition) => competition.startsAt < competition.endsAt, 'It ends after it starts')
export type Competition = z.infer<typeof Competition>

/**
 * Who plays the championship: whoever was signed up, on a team or waiting for
 * one, and everyone on a roster, in that order. Never the whole group by
 * default: a championship is made of the people the organizer picked.
 */
export function competitionPlayers(
  competition: Pick<Competition, 'players' | 'teams' | 'keepers'>,
): PlayerId[] {
  return [
    ...new Set([
      ...(competition.players ?? []),
      ...(competition.keepers ?? []),
      ...competition.teams.flatMap(teamRoster),
    ]),
  ]
}

/**
 * The clock a championship is on (`timeZone`): its dates, team hours,
 * scheduling and the times its pages show, wherever they show. One the
 * runtime cannot read is Sao Paulo's, so no clock breaks on it.
 */
export function competitionTimeZone(competition: Pick<Competition, 'timeZone'>): string {
  return isKnownTimeZone(competition.timeZone) ? competition.timeZone : defaultSettings.timeZone
}

/** The settings as one value, for compare-and-set. */
export function settingsOf(competition: Competition): CompetitionSettings {
  return {
    matchMinutes: competition.matchMinutes,
    restMinutes: competition.restMinutes,
    timeZone: competition.timeZone,
    discipline: competition.discipline,
    registration: competition.registration,
    availability: competition.availability,
    referees: competition.referees,
  }
}

/**
 * Equal stages. Both sides are parsed, so their keys come in the schema's
 * order: a stored row comes back from Postgres `jsonb` with its keys sorted.
 */
export function sameStages(a: readonly Stage[], b: readonly Stage[]): boolean {
  const Stages = z.array(Stage)
  return JSON.stringify(Stages.parse(a)) === JSON.stringify(Stages.parse(b))
}

/** Equal settings. Both sides are parsed, so their keys come in the schema's order. */
export function sameSettings(a: CompetitionSettings, b: CompetitionSettings): boolean {
  return (
    JSON.stringify(CompetitionSettings.parse(a)) === JSON.stringify(CompetitionSettings.parse(b))
  )
}

/* --------------------------------- Rulings -------------------------------- */

/**
 * A team leaving. `byHalf` annuls its games if it played fewer than half of
 * them and otherwise counts the rest as W.O., as Brazilian regulations do.
 */
export const WithdrawalRule = z.enum(['annul', 'walkover', 'byHalf'])
export type WithdrawalRule = z.infer<typeof WithdrawalRule>

export const RulingBody = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('withdrawal'), teamId: TeamId, rule: WithdrawalRule }),
  /** Points taken (negative) or given back, in one stage's table. */
  z.object({
    kind: z.literal('points'),
    stageId: StageId,
    teamId: TeamId,
    points: z.number().int().min(-99).max(99),
  }),
  /**
   * A draw of lots, or the organizer's call, for teams nothing else separates:
   * their order in one table (a group is 0-based).
   */
  z.object({
    kind: z.literal('lots'),
    stageId: StageId,
    group: z.number().int().nonnegative().optional(),
    order: z.array(TeamId).min(2).max(maxCompetitionTeams),
  }),
  /** Games added to (positive) or taken off (negative) a player's suspension. */
  z.object({
    kind: z.literal('suspension'),
    teamId: TeamId,
    playerId: PlayerId,
    games: z
      .number()
      .int()
      .min(-10)
      .max(10)
      .refine((games) => games !== 0, 'A change of at least one game'),
  }),
  /** Lets one player join a roster after registration closed. */
  z.object({ kind: z.literal('lateEntry'), teamId: TeamId, playerId: PlayerId }),
  /** Takes back an earlier ruling. */
  z.object({ kind: z.literal('void'), targetId: RulingId }),
])
export type RulingBody = z.infer<typeof RulingBody>

/**
 * A decision about a competition that others act on. Append-only: it is
 * taken back by a `void` ruling, never edited, and it always says why.
 */
export const Ruling = z.object({
  id: RulingId,
  competitionId: CompetitionId,
  at: Instant,
  by: PlayerId,
  reason: z.string().trim().min(1).max(280),
  body: RulingBody,
})
export type Ruling = z.infer<typeof Ruling>

/** The rulings that stand: not voided by a later one. */
export function standingRulings(rulings: readonly Ruling[]): Ruling[] {
  const voided = new Set(
    rulings.flatMap((ruling) => (ruling.body.kind === 'void' ? [ruling.body.targetId] : [])),
  )
  return rulings.filter((ruling) => ruling.body.kind !== 'void' && !voided.has(ruling.id))
}

/** Each withdrawn team and its rule. */
export function withdrawalsOf(rulings: readonly Ruling[]): ReadonlyMap<TeamId, WithdrawalRule> {
  return new Map(
    standingRulings(rulings).flatMap((ruling) =>
      ruling.body.kind === 'withdrawal' ? [[ruling.body.teamId, ruling.body.rule] as const] : [],
    ),
  )
}

/* ------------------------------- Game plans ------------------------------- */

export const PostponeReason = z.enum(['rain', 'court', 'team', 'other'])
export type PostponeReason = z.infer<typeof PostponeReason>

/** What an organizer decides about a competition game before it is played. */
export const MatchPlan = z.object({
  homeTeamId: TeamId,
  awayTeamId: TeamId,
  round: z.number().int().min(1).max(99),
  scheduledAt: Instant.nullable(),
  courtId: CourtId.nullable(),
  /** Taken off the schedule, and why. A new time clears it. */
  postponed: PostponeReason.nullable(),
  refereeId: RefereeId.nullable(),
  /**
   * Reforcos asked for this game alone, by side: someone from another team or
   * from outside lending a hand (`reinforcement.ts`). Absent: none.
   */
  reinforcements: MatchReinforcements.optional(),
  /**
   * Which of the championship's goalkeepers keeps each goal in this game,
   * over the default (`keepersFor`). Absent: the default.
   */
  keepers: MatchKeepers.optional(),
})
export type MatchPlan = z.infer<typeof MatchPlan>

/** A competition game's plan as it stands. */
export function planOf(match: Match): MatchPlan {
  const context = match.context.kind === 'competition' ? match.context : undefined
  return {
    homeTeamId: match.homeTeamId,
    awayTeamId: match.awayTeamId,
    round: context?.round ?? 1,
    scheduledAt: match.scheduledAt ?? null,
    courtId: context?.courtId ?? null,
    postponed: context?.postponed ?? null,
    refereeId: context?.refereeId ?? null,
    reinforcements: context?.reinforcements ?? { home: [], away: [] },
    ...(context?.keepers === undefined ? {} : { keepers: context.keepers }),
  }
}

function sameReinforcements(a: MatchPlan['reinforcements'], b: MatchPlan['reinforcements']) {
  const first = a ?? { home: [], away: [] }
  const second = b ?? { home: [], away: [] }
  return first.home.join() === second.home.join() && first.away.join() === second.away.join()
}

export function samePlan(a: MatchPlan, b: MatchPlan): boolean {
  return (
    a.homeTeamId === b.homeTeamId &&
    a.awayTeamId === b.awayTeamId &&
    a.round === b.round &&
    a.scheduledAt === b.scheduledAt &&
    a.courtId === b.courtId &&
    a.postponed === b.postponed &&
    a.refereeId === b.refereeId &&
    sameReinforcements(a.reinforcements, b.reinforcements) &&
    a.keepers?.home === b.keepers?.home &&
    a.keepers?.away === b.keepers?.away
  )
}

/* ------------------------- What an organizer may do ------------------------ */

export type MatchEdit = 'schedule' | 'pairing' | 'discard' | 'restore' | 'walkover'

/** The stage a game belongs to. */
export function stageOfMatch(competition: Competition, match: Match): Stage | undefined {
  if (match.context.kind !== 'competition') return undefined
  const { stageId } = match.context
  return competition.stages.find((stage) => stage.id === stageId)
}

/** Stages that take games added by hand: leagues and groups, which the engine does not pair. */
export function manualStages(competition: Competition): ManualStage[] {
  if (competition.status === 'finished') return []
  return competition.stages.filter(isManualStage)
}

/**
 * What may be changed about one game. The games of a bracket or a Swiss
 * stage come from the engine, so only when and where they are played can
 * change.
 */
export function matchEdits(
  competition: Competition,
  match: Match,
  played: boolean,
): ReadonlySet<MatchEdit> {
  const edits = new Set<MatchEdit>()
  const stage = stageOfMatch(competition, match)
  if (competition.status === 'finished' || !stage) return edits
  if (match.status === 'discarded') {
    if (isManualStage(stage)) edits.add('restore')
    return edits
  }
  if (!played) {
    if (match.status === 'scheduled') edits.add('schedule')
    edits.add('walkover')
  }
  if (!isManualStage(stage)) return edits
  if (!played && match.status === 'scheduled') edits.add('pairing')
  edits.add('discard')
  return edits
}

/** Whether registration is still open at `now`. */
export function registrationOpen(competition: Competition, now: Instant): boolean {
  const { closesAt } = competition.registration
  return closesAt === null || now < closesAt
}

/**
 * Whether teams can join. A bracket or a Swiss draw is made from the teams
 * it starts with, and a newcomer would reopen a first stage already complete.
 */
export function mayAddTeams(
  competition: Competition,
  state: { firstStageComplete: boolean; now: Instant },
): boolean {
  const first = competition.stages[0]
  return (
    competition.status !== 'finished' &&
    competition.teams.length < maxCompetitionTeams &&
    first !== undefined &&
    isManualStage(first) &&
    !state.firstStageComplete &&
    registrationOpen(competition, state.now)
  )
}

/**
 * A team leaves only before it has played: its games still to play go aside
 * with it. Afterwards it withdraws. Groups are drawn from the teams, so once a
 * group game is played nobody leaves: everyone else would move group.
 */
export function mayRemoveTeam(
  competition: Competition,
  matches: readonly Match[],
  teamId: TeamId,
  played: (match: Match) => boolean,
  state: { firstStageComplete: boolean; now: Instant },
): boolean {
  const counted = matches.filter((match) => match.status !== 'discarded' && played(match))
  const first = competition.stages[0]
  const drawn =
    first?.kind === 'groups' &&
    counted.some(
      (match) => match.context.kind === 'competition' && match.context.stageId === first.id,
    )
  return (
    competition.status !== 'finished' &&
    first !== undefined &&
    isManualStage(first) &&
    !state.firstStageComplete &&
    !drawn &&
    !counted.some((match) => match.homeTeamId === teamId || match.awayTeamId === teamId)
  )
}

export type TeamsProblem = 'duplicateTeam' | 'duplicatePlayer' | 'tooManyPlayers' | 'closed'

/**
 * Why a set of teams cannot stand, or `undefined`. A roster may change at any
 * time, except that nobody new joins once registration closed (unless a
 * `lateEntry` ruling lets them) and a roster stays within `maxPlayers`.
 */
export function competitionTeamsProblem(
  teams: readonly CompetitionTeam[],
  rules?: {
    competition: Competition
    before: readonly CompetitionTeam[]
    rulings: readonly Ruling[]
    now: Instant
  },
): TeamsProblem | undefined {
  if (new Set(teams.map((team) => team.id)).size !== teams.length) return 'duplicateTeam'
  const everyone = teams.flatMap(teamRoster)
  if (new Set(everyone).size !== everyone.length) return 'duplicatePlayer'
  if (!rules) return undefined
  const { maxPlayers } = rules.competition.registration
  const was = new Map(rules.before.map((team) => [team.id, new Set(teamRoster(team))]))
  for (const team of teams) {
    const roster = teamRoster(team)
    const before = was.get(team.id)
    /* A roster already over a limit set later may shrink, never grow. */
    if (maxPlayers !== null && roster.length > Math.max(maxPlayers, before?.size ?? 0)) {
      return 'tooManyPlayers'
    }
  }
  if (registrationOpen(rules.competition, rules.now)) return undefined
  const allowed = new Set(
    standingRulings(rules.rulings).flatMap((ruling) =>
      ruling.body.kind === 'lateEntry' ? [`${ruling.body.teamId}/${ruling.body.playerId}`] : [],
    ),
  )
  for (const team of teams) {
    const before = was.get(team.id)
    for (const playerId of teamRoster(team)) {
      if (before?.has(playerId)) continue
      if (!allowed.has(`${team.id}/${playerId}`)) return 'closed'
    }
  }
  return undefined
}

/** Rosters below the competition's least: a warning, never a refusal. */
export function shortRosters(competition: Competition): TeamId[] {
  const { minPlayers } = competition.registration
  if (minPlayers === null) return []
  return competition.teams
    .filter((team) => teamRoster(team).length < minPlayers)
    .map((team) => team.id)
}

/* ------------------------------ Round-robins ------------------------------ */

export type Pairing = { home: TeamId; away: TeamId }

/**
 * Single round-robin by the circle method. With an odd number of teams, one
 * team rests each round. Home and away alternate so no team hosts every round.
 */
export function generateRoundRobin(teamIds: readonly TeamId[]): Pairing[][] {
  if (teamIds.length < 2) return []
  const slots: (TeamId | null)[] = [...teamIds]
  if (slots.length % 2 === 1) slots.push(null)
  const half = slots.length / 2
  const rounds: Pairing[][] = []
  for (let round = 0; round < slots.length - 1; round++) {
    const pairings: Pairing[] = []
    for (let i = 0; i < half; i++) {
      const a = slots[i]
      const b = slots[slots.length - 1 - i]
      if (!a || !b) continue
      pairings.push(round % 2 === 0 ? { home: a, away: b } : { home: b, away: a })
    }
    rounds.push(pairings)
    /* Keep the first slot fixed and rotate the rest clockwise. */
    const last = slots.pop()
    if (last !== undefined) slots.splice(1, 0, last)
  }
  return rounds
}

/* --------------------------------- Scorers -------------------------------- */

export type ScorerRow = { playerId: PlayerId; goals: number; assists: number }

/** Players with at least one goal, most goals first, assists as tiebreak. */
export function topScorers(events: readonly MatchEvent[]): ScorerRow[] {
  return [...tallyPlayers(events)]
    .filter(([, tally]) => tally.goals > 0)
    .map(([playerId, tally]) => ({ playerId, goals: tally.goals, assists: tally.assists }))
    .sort(
      (a, b) => b.goals - a.goals || b.assists - a.assists || a.playerId.localeCompare(b.playerId),
    )
}
