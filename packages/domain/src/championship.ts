import {
  generateRoundRobin,
  isManualStage,
  standingRulings,
  withdrawalsOf,
  type BracketStage,
  type Competition,
  type DoubleEliminationStage,
  type Entry,
  type KnockoutStage,
  type ManualStage,
  type Pairing,
  type Ruling,
  type Seeding,
  type Stage,
  type SwissStage,
  type TableStage,
  type Tiebreaker,
  type TieRule,
  type WalkoverRule,
} from './competition'
import { matchResultOf } from './decider'
import { MatchId, type StageId, type TeamId } from './ids'
import { type AbandonDecision, type Match, type MatchEvent, type Score, type Side } from './match'

/*
 * The championship as it stands, derived from its stages, games, match log
 * and rulings. Nothing here is stored: a corrected result, a withdrawal or a
 * voided W.O. flows through every table, bracket and later stage by itself.
 * The server creates the games `fixtures` lists; the screens read the rest.
 */

export type EventsByMatch = ReadonlyMap<MatchId, readonly MatchEvent[]>
const noEvents: readonly MatchEvent[] = []

/* --------------------------------- Results -------------------------------- */

export type Absent = 'home' | 'away' | 'both'

/** The W.O. that stands on a game: the latest official one nobody voided. */
export function walkoverOf(events: readonly MatchEvent[]): Absent | undefined {
  const official = events.filter((event) => event.status === 'official')
  const voided = new Set(
    official.flatMap((event) => (event.type === 'void' ? [event.targetId] : [])),
  )
  const standing = official
    .filter((event) => event.type === 'walkover' && !voided.has(event.id))
    .sort((a, b) => a.at.localeCompare(b.at) || a.seq - b.seq)
    .at(-1)
  return standing?.type === 'walkover' ? standing.absent : undefined
}

/** What stands on an abandoned game: the latest official decision nobody voided. */
export function abandonmentOf(events: readonly MatchEvent[]): AbandonDecision | undefined {
  const official = events.filter((event) => event.status === 'official')
  const voided = new Set(
    official.flatMap((event) => (event.type === 'void' ? [event.targetId] : [])),
  )
  const standing = official
    .filter((event) => event.type === 'abandoned' && !voided.has(event.id))
    .sort((a, b) => a.at.localeCompare(b.at) || a.seq - b.seq)
    .at(-1)
  return standing?.type === 'abandoned' ? standing.decision : undefined
}

/** An abandoned game to be played again: it counts for nothing, and a new game takes its place. */
export function isReplayed(events: readonly MatchEvent[]): boolean {
  return abandonmentOf(events) === 'replay'
}

/**
 * A game's result as tables read it. `absent` marks a W.O. `shootout`: who won
 * the shoot-out or the call of a level game (never for a W.O. or an award).
 */
export type Result = { home: number; away: number; absent?: Absent; shootout?: Side }

/**
 * Whether a game has happened, by its own log: started, decided by W.O., or
 * abandoned (unless it was sent back to the schedule to resume).
 */
export function isPlayed(match: Match, events: readonly MatchEvent[]): boolean {
  const abandoned = abandonmentOf(events)
  if (abandoned !== undefined && abandoned !== 'resume') return true
  return match.status === 'finished' || match.status === 'live' || walkoverOf(events) !== undefined
}

/**
 * Whether a championship's play has begun, for what may change only before
 * (its game format and players per team, `updateCompetition`): a game of it
 * has a date, or has been played or is under way. A game set aside
 * (`discarded`, or shelved by a change of stages) counts only if it was played.
 */
export function competitionPlayStarted(
  matches: readonly Match[],
  eventsOf: (match: Match) => readonly MatchEvent[],
): boolean {
  return matches.some(
    (match) =>
      isPlayed(match, eventsOf(match)) ||
      (match.status !== 'discarded' && match.scheduledAt !== undefined),
  )
}

/**
 * Whether a game's goals count for scorers: its score is what counts in the
 * table. Not for a W.O., an award, a replayed game or an undecided abandonment.
 */
export function goalsCount(match: Match, events: readonly MatchEvent[]): boolean {
  if (match.status === 'discarded' || walkoverOf(events) !== undefined) return false
  const abandoned = abandonmentOf(events)
  return abandoned === undefined || abandoned === 'stands' || abandoned === 'resume'
}

function walkoverResult(absent: Absent, rule: WalkoverRule): Result {
  if (absent === 'both') return { home: 0, away: 0, absent }
  return absent === 'home'
    ? { home: 0, away: rule.goals, absent }
    : { home: rule.goals, away: 0, absent }
}

/** A played game's score, with who won its decider when it is level. */
function playedResult(match: Match, events: readonly MatchEvent[]): Result {
  const result = matchResultOf(match, events)
  const { score } = result
  if (score.home !== score.away || result.winner === undefined) return score
  return { ...score, shootout: result.winner }
}

/** What a game says on its own, before any withdrawal is applied. */
export function ownResult(
  match: Match,
  events: readonly MatchEvent[],
  rule: WalkoverRule,
): Result | undefined {
  if (match.status === 'discarded') return undefined
  const absent = walkoverOf(events)
  if (absent !== undefined) return walkoverResult(absent, rule)
  switch (abandonmentOf(events)) {
    case 'pending':
    case 'replay':
      return undefined
    case 'stands':
      return playedResult(match, events)
    case 'awardHome':
      return walkoverResult('away', rule)
    case 'awardAway':
      return walkoverResult('home', rule)
    case 'resume':
    case undefined:
      return match.status === 'finished' ? playedResult(match, events) : undefined
  }
}

/** A withdrawn team's rule, resolved: what happens to its games. */
type Gone = ReadonlyMap<TeamId, 'annul' | 'walkover'>

/** `annulled`: the game counts for nobody, because a team withdrew under that rule. */
export type GameOutcome = Result | 'annulled' | undefined

function outcomeOf(match: Match, events: readonly MatchEvent[], rule: WalkoverRule, gone: Gone) {
  const home = gone.get(match.homeTeamId)
  const away = gone.get(match.awayTeamId)
  if (home === 'annul' || away === 'annul') return 'annulled'
  const own = ownResult(match, events, rule)
  if (own) return own
  if (home === undefined && away === undefined) return undefined
  return walkoverResult(home && away ? 'both' : home ? 'home' : 'away', rule)
}

/** Each withdrawal's rule as it applies now: `byHalf` looks at how many games were played. */
function resolveWithdrawals(
  rulings: readonly Ruling[],
  matches: readonly Match[],
  events: EventsByMatch,
): Gone {
  const gone = new Map<TeamId, 'annul' | 'walkover'>()
  for (const [teamId, rule] of withdrawalsOf(rulings)) {
    if (rule !== 'byHalf') {
      gone.set(teamId, rule)
      continue
    }
    const games = matches.filter(
      (match) =>
        match.status !== 'discarded' &&
        (match.homeTeamId === teamId || match.awayTeamId === teamId),
    )
    const played = games.filter((match) => {
      const log = events.get(match.id) ?? noEvents
      return !isReplayed(log) && isPlayed(match, log) && match.status !== 'live'
    }).length
    gone.set(teamId, played * 2 < games.length ? 'annul' : 'walkover')
  }
  return gone
}

/* ---------------------------------- Tables -------------------------------- */

export type TableRow = {
  teamId: TeamId
  played: number
  won: number
  drawn: number
  lost: number
  goalsFor: number
  goalsAgainst: number
  goalDifference: number
  /** Includes `adjustment`. */
  points: number
  /** Points given or taken by rulings. */
  adjustment: number
  /** Level games won in a shoot-out or a call: still draws in `drawn`. */
  shootoutWon: number
  /** Swiss rounds without an opponent, each counted as a win with no goals. */
  byes: number
  reds: number
  yellows: number
  withdrawn: boolean
  /** 1-based. Rows nothing separates share a rank, and their order is not decided. */
  rank: number
  /** Shares its rank with another row. */
  tied: boolean
  /** The last few games, oldest first, so the newest reads last as on any league table. */
  form: FormGame[]
  /** Points won out of those at stake, from 0 to 1, rulings left out. `null` before a game. */
  rate: number | null
}

/** How many games a table's form looks back. */
const tableFormLength = 5

/** One game of a team's form, from that team's side. */
export type FormGame = {
  matchId: MatchId
  opponentId: TeamId
  outcome: 'win' | 'draw' | 'loss'
  goalsFor: number
  goalsAgainst: number
  /** A draw settled by a shoot-out or a call: whether this team won it. */
  shootout?: 'won' | 'lost'
}

type Game = { match: Match; result: Result }

/**
 * When a game was played, for its place in a team's form: the clock where
 * there is one, then the schedule, then the round. Callers pass games in
 * whatever order they keep them.
 */
function playedOrder(a: Game, b: Game): number {
  const first = a.match.endedAt ?? a.match.startedAt ?? a.match.scheduledAt ?? ''
  const second = b.match.endedAt ?? b.match.startedAt ?? b.match.scheduledAt ?? ''
  return first.localeCompare(second) || roundOf(a) - roundOf(b)
}

function roundOf(game: Game): number {
  return game.match.context.kind === 'competition' ? game.match.context.round : 0
}

function emptyRow(teamId: TeamId, adjustment: number, withdrawn: boolean): TableRow {
  return {
    teamId,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    goalDifference: 0,
    points: adjustment,
    adjustment,
    shootoutWon: 0,
    byes: 0,
    reds: 0,
    yellows: 0,
    withdrawn,
    rank: 0,
    tied: false,
    form: [],
    rate: null,
  }
}

/** What a table counts points by: a draw's points, or a shoot-out's when the stage has them. */
type PointRules = Pick<TableStage, 'points' | 'shootout'>

/**
 * Rows of a set of teams from their games. A game counts for each of its
 * teams that is in the set: paired groups count games against the other group.
 */
function tally(
  teamIds: readonly TeamId[],
  games: readonly Game[],
  rules: PointRules,
  adjustments: ReadonlyMap<TeamId, number>,
  withdrawn: ReadonlySet<TeamId>,
  byes: ReadonlyMap<TeamId, number> = new Map(),
): Map<TeamId, TableRow> {
  const rows = new Map(
    teamIds.map((id) => [id, emptyRow(id, adjustments.get(id) ?? 0, withdrawn.has(id))]),
  )
  const { points } = rules
  for (const [teamId, count] of byes) {
    const row = rows.get(teamId)
    if (!row) continue
    row.byes = count
    row.points += count * points.win
  }
  /* Stable, so games with no time keep the order they came in. */
  for (const { match, result } of [...games].sort(playedOrder)) {
    for (const [row, own, other, absent, opponentId, side] of [
      [
        rows.get(match.homeTeamId),
        result.home,
        result.away,
        result.absent === 'home' || result.absent === 'both',
        match.awayTeamId,
        'home',
      ],
      [
        rows.get(match.awayTeamId),
        result.away,
        result.home,
        result.absent === 'away' || result.absent === 'both',
        match.homeTeamId,
        'away',
      ],
    ] as const) {
      if (!row) continue
      /* A team that did not come loses, even when the other did not come either. */
      const outcome: FormGame['outcome'] =
        absent || own < other ? 'loss' : own > other ? 'win' : 'draw'
      const shootout: FormGame['shootout'] =
        outcome === 'draw' && result.shootout !== undefined
          ? result.shootout === side
            ? 'won'
            : 'lost'
          : undefined
      row.form = [
        ...row.form,
        {
          matchId: match.id,
          opponentId,
          outcome,
          goalsFor: own,
          goalsAgainst: other,
          ...(shootout === undefined ? {} : { shootout }),
        },
      ].slice(-tableFormLength)
      row.played += 1
      row.goalsFor += own
      row.goalsAgainst += other
      row.goalDifference = row.goalsFor - row.goalsAgainst
      if (outcome === 'loss') {
        row.lost += 1
        row.points += points.loss
      } else if (outcome === 'win') {
        row.won += 1
        row.points += points.win
      } else {
        /* Still a draw; with shoot-out points its winner and loser take those instead. */
        row.drawn += 1
        if (shootout === 'won') row.shootoutWon += 1
        row.points +=
          rules.shootout === undefined || shootout === undefined
            ? points.draw
            : shootout === 'won'
              ? rules.shootout.win
              : rules.shootout.loss
      }
    }
  }
  return rows
}

type Key = readonly number[]

function compareKeys(a: Key, b: Key): number {
  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    const diff = (b[index] ?? 0) - (a[index] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

/** Split level rows by a key, best first, keeping each part in its order. */
function splitBy(rows: readonly TableRow[], key: (row: TableRow) => Key): TableRow[][] {
  const keyed = rows.map((row) => ({ row, key: key(row) }))
  const sorted = [...keyed].sort((a, b) => compareKeys(a.key, b.key))
  const parts: TableRow[][] = []
  let previous: Key | undefined
  for (const { row, key: value } of sorted) {
    if (previous && compareKeys(previous, value) === 0) parts.at(-1)?.push(row)
    else parts.push([row])
    previous = value
  }
  return parts
}

function criterionKey(
  criterion: Tiebreaker,
  level: readonly TableRow[],
  games: readonly Game[],
  rules: PointRules,
  field: ReadonlyMap<TeamId, number>,
): (row: TableRow) => Key {
  switch (criterion) {
    case 'opponentsPoints':
      return (row) => [
        games.reduce((sum, { match }) => {
          if (match.homeTeamId === row.teamId) return sum + (field.get(match.awayTeamId) ?? 0)
          if (match.awayTeamId === row.teamId) return sum + (field.get(match.homeTeamId) ?? 0)
          return sum
        }, 0),
      ]
    case 'wins':
      return (row) => [row.won]
    case 'goalDifference':
      return (row) => [row.goalDifference]
    case 'goalsFor':
      return (row) => [row.goalsFor]
    case 'goalsAgainst':
      return (row) => [-row.goalsAgainst]
    case 'fewerReds':
      return (row) => [-row.reds]
    case 'fewerYellows':
      return (row) => [-row.yellows]
    case 'headToHead': {
      /* A table of the games among the level teams only. */
      const ids = new Set(level.map((row) => row.teamId))
      const among = games.filter(
        ({ match }) => ids.has(match.homeTeamId) && ids.has(match.awayTeamId),
      )
      const mini = tally([...ids], among, rules, new Map(), new Set())
      return (row) => {
        const own = mini.get(row.teamId)
        return own ? [own.points, own.goalDifference, own.goalsFor] : [0, 0, 0]
      }
    }
  }
}

/**
 * The table of a set of teams from their games: points, then the stage's
 * tiebreakers in order. What nothing separates keeps the order of `teamIds`
 * and is marked `tied`. Withdrawn teams are listed last.
 */
export function tableOf(
  teamIds: readonly TeamId[],
  games: readonly Game[],
  rules: Pick<TableStage, 'points' | 'tiebreakers' | 'shootout'>,
  options: {
    adjustments?: ReadonlyMap<TeamId, number>
    cards?: ReadonlyMap<TeamId, { reds: number; yellows: number }>
    withdrawn?: ReadonlySet<TeamId>
    /** Orders drawn by lots: the last word on teams nothing else separates. */
    lots?: readonly (readonly TeamId[])[]
    /** Swiss byes per team. */
    byes?: ReadonlyMap<TeamId, number>
    /** Every team's points in the stage, for `opponentsPoints` across groups. */
    field?: ReadonlyMap<TeamId, number>
  } = {},
): TableRow[] {
  const withdrawn = options.withdrawn ?? new Set<TeamId>()
  const rows = tally(
    teamIds,
    games,
    rules,
    options.adjustments ?? new Map(),
    withdrawn,
    options.byes,
  )
  for (const [teamId, counts] of options.cards ?? []) {
    const row = rows.get(teamId)
    if (row) Object.assign(row, counts)
  }
  const field =
    options.field ?? new Map([...rows.values()].map((row) => [row.teamId, row.points] as const))
  const order = new Map(teamIds.map((id, index) => [id, index]))
  function rank(list: readonly TableRow[]): TableRow[][] {
    let parts = splitBy(list, (row) => [row.points])
    for (const criterion of rules.tiebreakers) {
      parts = parts.flatMap((part) =>
        part.length < 2
          ? [part]
          : splitBy(part, criterionKey(criterion, part, games, rules, field)),
      )
    }
    return parts.flatMap((part) => {
      const byOrder = [...part].sort(
        (a, b) => (order.get(a.teamId) ?? 0) - (order.get(b.teamId) ?? 0),
      )
      if (part.length < 2) return [byOrder]
      /* The latest draw that covers every level team settles them. */
      const drawn = [...(options.lots ?? [])]
        .reverse()
        .find((lot) => part.every((row) => lot.includes(row.teamId)))
      if (!drawn) return [byOrder]
      return [...part]
        .sort((a, b) => drawn.indexOf(a.teamId) - drawn.indexOf(b.teamId))
        .map((row) => [row])
    })
  }
  const all = [...rows.values()]
  const parts = [
    ...rank(all.filter((row) => !row.withdrawn)),
    ...rank(all.filter((row) => row.withdrawn)),
  ]
  let place = 1
  return parts.flatMap((part) => {
    const rows = part.map((row) => {
      const stake = (row.played + row.byes) * rules.points.win
      return {
        ...row,
        rank: place,
        tied: part.length > 1,
        rate: stake === 0 ? null : (row.points - row.adjustment) / stake,
      }
    })
    place += part.length
    return rows
  })
}

/** Whether places `from` to `to` (1-based) of a table are settled: no tie crosses either edge. */
export function placesSettled(table: readonly TableRow[], from: number, to: number): boolean {
  return [from - 1, to].every((edge) => {
    const before = table[edge - 1]
    const after = table[edge]
    return before?.rank !== after?.rank || before === undefined
  })
}

/* --------------------------------- Seeding -------------------------------- */

/** A small generator, so a draw comes out the same from the same number. */
function random(seed: number): () => number {
  let state = seed >>> 0
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
}

function shuffled<T>(items: readonly T[], next: () => number): T[] {
  const copy = [...items]
  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(next() * (index + 1))
    const a = copy[index]
    const b = copy[other]
    if (a === undefined || b === undefined) continue
    copy[index] = b
    copy[other] = a
  }
  return copy
}

/** Teams in the order a stage places them: as they entered, or drawn within pots of `pot`. */
export function seeded<T>(teamIds: readonly T[], seeding: Seeding, pot: number): T[] {
  if (seeding.kind === 'order') return [...teamIds]
  const next = random(seeding.seed)
  const result: T[] = []
  for (let start = 0; start < teamIds.length; start += pot) {
    result.push(...shuffled(teamIds.slice(start, start + pot), next))
  }
  return result
}

/**
 * Groups from teams in seed order: one pot per `groupCount` teams, placed in
 * a snake so the best of each pot are spread across the groups.
 */
export function drawGroups(
  teamIds: readonly TeamId[],
  groupCount: number,
  seeding: Seeding,
): TeamId[][] {
  const order = seeded(teamIds, seeding, groupCount)
  const groups: TeamId[][] = Array.from({ length: groupCount }, () => [])
  order.forEach((teamId, index) => {
    const pot = Math.floor(index / groupCount)
    const place = index % groupCount
    groups[pot % 2 === 0 ? place : groupCount - 1 - place]?.push(teamId)
  })
  return groups
}

/* ------------------------------ Round-robins ------------------------------ */

/** Rounds of a league or a group: the return games mirror the first, and a league phase stops early. */
function rounds(teamIds: readonly TeamId[], legs: 1 | 2, gamesEach?: number): Pairing[][] {
  const first = generateRoundRobin(teamIds)
  const all =
    legs === 2
      ? [
          ...first,
          ...first.map((round) => round.map(({ home, away }) => ({ home: away, away: home }))),
        ]
      : first
  return gamesEach === undefined ? all : all.slice(0, gamesEach)
}

/* --------------------------------- Fixtures ------------------------------- */

/** A game the format says should exist now. */
export type Fixture = {
  key: string
  stageId: StageId
  round: number
  group?: number
  tie?: number
  leg?: 1 | 2
  bracket?: Bracket
  home: TeamId
  away: TeamId
}

/** The parts of a double elimination. */
export type Bracket = 'upper' | 'lower' | 'final'

/**
 * A fixture's identity. In a table stage it is the pair of teams (and the
 * leg), so a team that joins late adds its games without moving anyone
 * else's. In a knockout it is the place in the bracket.
 */
export function fixtureKey(parts: {
  stageId: StageId
  round: number
  group?: number | undefined
  /** Paired groups: the pair of groups, 0 for A and B. */
  pairOfGroups?: number | undefined
  tie?: number | undefined
  leg?: 1 | 2 | undefined
  pair?: readonly [TeamId, TeamId] | undefined
  bracket?: Bracket | undefined
}): string {
  const pair = parts.pair ? [...parts.pair].sort().join('~') : undefined
  /* New parts only ever add a suffix, so the keys of existing games never change. */
  return [
    parts.stageId,
    parts.group === undefined ? '' : `g${String(parts.group)}`,
    parts.pairOfGroups === undefined ? '' : `p${String(parts.pairOfGroups)}`,
    pair ?? `r${String(parts.round)}`,
    parts.tie === undefined || pair !== undefined ? '' : `t${String(parts.tie)}`,
    parts.leg === undefined ? '' : `l${String(parts.leg)}`,
    parts.bracket ?? '',
  ]
    .filter(Boolean)
    .join('.')
}

/* --------------------------------- Brackets ------------------------------- */

/**
 * Seed positions for a bracket of `size` (a power of two), arranged so that the
 * best seeds can only meet in the last rounds: [0, 3, 1, 2] for four teams.
 */
function seedOrder(size: number): number[] {
  let order = [0]
  while (order.length < size) {
    const doubled = order.length * 2
    order = order.flatMap((seed) => [seed, doubled - 1 - seed])
  }
  return order
}

/**
 * One knockout tie. A team is `undefined` while it is not known yet and `null`
 * where there is nobody (a bye, or a tie whose two teams both withdrew).
 */
export type KnockoutTie = {
  round: number
  index: number
  /** The better seed: hosts the single game, or the second leg. */
  home: TeamId | null | undefined
  away: TeamId | null | undefined
  /** In the order they are played. Absent legs have no game yet. */
  legs: (Match | undefined)[]
  rule: TieRule
  /** Goals over every leg, from the better seed's side, once all legs have a result. */
  aggregate: { home: number; away: number } | undefined
  winner: TeamId | null | undefined
  loser: TeamId | null | undefined
  third: boolean
  /**
   * How a level aggregate was settled, set only then. `score`: the shoot-out's,
   * from the last leg's home side, which is the tie's `home`; `null` without one.
   */
  decided?: { by: 'shootout' | 'penalties' | 'lots' | 'betterPlaced'; score: Score | null }
}

function bracketSize(count: number): number {
  let size = 2
  while (size < count) size *= 2
  return size
}

function legsOf(
  rule: TieRule,
  home: TeamId,
  away: TeamId,
): { leg: 1 | 2; home: TeamId; away: TeamId }[] {
  return rule.legs === 1
    ? [{ leg: 1, home, away }]
    : [
        { leg: 1, home: away, away: home },
        { leg: 2, home, away },
      ]
}

type Context = {
  events: EventsByMatch
  gone: Gone
  withdrawn: ReadonlySet<TeamId>
}

function settleTie(
  tie: Omit<KnockoutTie, 'aggregate' | 'winner' | 'loser'>,
  stage: { walkover: WalkoverRule },
  context: Context,
): KnockoutTie {
  const { home, away } = tie
  const open = { ...tie, aggregate: undefined, winner: undefined, loser: undefined }
  if (home === undefined || away === undefined) return open
  if (home === null || away === null) {
    const winner = home ?? away
    return { ...open, winner, loser: null }
  }
  /* Whoever withdrew is out of a knockout, whatever the rule says about tables. */
  const homeGone = context.withdrawn.has(home)
  const awayGone = context.withdrawn.has(away)
  if (homeGone || awayGone) {
    if (homeGone && awayGone) return { ...open, winner: null, loser: null }
    return { ...open, winner: homeGone ? away : home, loser: homeGone ? home : away }
  }
  const expected = legsOf(tie.rule, home, away)
  let aggregate = { home: 0, away: 0 }
  for (const [index, plan] of expected.entries()) {
    const match = tie.legs[index]
    if (!match) return open
    const result = ownResult(match, context.events.get(match.id) ?? noEvents, stage.walkover)
    if (!result) return open
    const forHome = plan.home === home ? result.home : result.away
    const forAway = plan.home === home ? result.away : result.home
    /* Nobody came to either side: neither goes through. */
    if (result.absent === 'both') return { ...open, winner: null, loser: null }
    aggregate = { home: aggregate.home + forHome, away: aggregate.away + forAway }
  }
  const settled = { ...open, aggregate }
  if (aggregate.home !== aggregate.away) {
    const winner = aggregate.home > aggregate.away ? home : away
    return { ...settled, winner, loser: winner === home ? away : home }
  }
  /* Level: the last leg's shoot-out or call first, even under "the better seed". */
  const last = tie.legs.at(-1)
  const decider = last
    ? matchResultOf(last, context.events.get(last.id) ?? noEvents, { level: true }).decider
    : undefined
  if (last && decider?.winner !== undefined) {
    const winner = decider.winner === 'home' ? last.homeTeamId : last.awayTeamId
    if (winner === home || winner === away) {
      return {
        ...settled,
        winner,
        loser: winner === home ? away : home,
        decided:
          decider.kind === 'shootout'
            ? { by: 'shootout', score: decider.score }
            : { by: decider.by, score: null },
      }
    }
  }
  if (tie.rule.level === 'betterPlaced') {
    return { ...settled, winner: home, loser: away, decided: { by: 'betterPlaced', score: null } }
  }
  return settled
}

/**
 * Whether a tie would be level with `score` as the result of its last leg
 * (`score` from that leg's home side, which is the tie's `home`). For one leg:
 * the score itself. For two: the first leg's `ownResult` turned to the tie's
 * sides, plus `score`. `undefined` while the first leg has no result. The one
 * place that adds a leg's score to a tie, so no screen flips home and away.
 */
export function tieLevelWith(
  tie: KnockoutTie,
  score: Score,
  events: EventsByMatch,
  walkover: WalkoverRule,
): boolean | undefined {
  if (tie.rule.legs === 1) return score.home === score.away
  const first = tie.legs[0]
  if (!first) return undefined
  const result = ownResult(first, events.get(first.id) ?? noEvents, walkover)
  if (!result) return undefined
  const flipped = first.homeTeamId !== tie.home
  const home = (flipped ? result.away : result.home) + score.home
  const away = (flipped ? result.home : result.away) + score.away
  return home === away
}

/** Builds ties from a bracket's games: the better seed hosts, unless `kept` says who. */
function tieMaker(
  stage: { walkover: WalkoverRule },
  games: readonly Match[],
  seedOf: ReadonlyMap<TeamId, number>,
  context: Context,
) {
  function gamesFor(round: number, index: number, home: TeamId, away: TeamId, rule: TieRule) {
    return legsOf(rule, home, away).map((plan) =>
      games.find(
        (match) =>
          match.context.kind === 'competition' &&
          match.context.round === round &&
          match.context.tie === index &&
          (match.context.leg ?? 1) === plan.leg &&
          match.homeTeamId === plan.home &&
          match.awayTeamId === plan.away,
      ),
    )
  }

  function ordered(a: TeamId | null | undefined, b: TeamId | null | undefined) {
    if (a && b && (seedOf.get(b) ?? 0) < (seedOf.get(a) ?? 0)) return [b, a] as const
    return [a, b] as const
  }

  return function build(
    round: number,
    index: number,
    a: TeamId | null | undefined,
    b: TeamId | null | undefined,
    rule: TieRule,
    options: { third?: boolean; kept?: boolean } = {},
  ): KnockoutTie {
    const [home, away] = options.kept ? [a, b] : ordered(a, b)
    const legs = home && away ? gamesFor(round, index, home, away, rule) : []
    return settleTie(
      { round, index, home, away, legs, rule, third: options.third ?? false },
      stage,
      context,
    )
  }
}

function pairsOf<T>(items: readonly T[]): [T | undefined, T | undefined][] {
  const pairs: [T | undefined, T | undefined][] = []
  for (let index = 0; index < items.length; index += 2) pairs.push([items[index], items[index + 1]])
  return pairs
}

/** The rounds of a knockout stage: ties from the seeding, then the winners of each round. */
export function bracketOf(
  stage: KnockoutStage,
  entrants: readonly TeamId[],
  games: readonly Match[],
  context: Context,
): KnockoutTie[][] {
  if (entrants.length < 2) return []
  const size = bracketSize(entrants.length)
  const total = Math.log2(size)
  const playing = Math.min(stage.rounds ?? total, total)
  const order = seedOrder(size)
  const seeds = seeded(entrants, stage.seeding, size)
  const build = tieMaker(stage, games, new Map(seeds.map((id, index) => [id, index])), context)

  const bracket: KnockoutTie[][] = []
  let previous: KnockoutTie[] = []
  for (let round = 1; round <= playing; round++) {
    const isFinal = round === total && playing === total
    const rule = isFinal ? stage.final : stage.tie
    const count = size / 2 ** round
    const current: KnockoutTie[] = []
    for (let index = 0; index < count; index++) {
      const [a, b] =
        round === 1
          ? [seeds[order[index * 2] ?? -1] ?? null, seeds[order[index * 2 + 1] ?? -1] ?? null]
          : [previous[index * 2]?.winner, previous[index * 2 + 1]?.winner]
      current.push(build(round, index, a, b, rule))
    }
    if (isFinal && stage.thirdPlace && total >= 2) {
      current.push(build(round, 1, previous[0]?.loser, previous[1]?.loser, rule, { third: true }))
    }
    bracket.push(current)
    previous = current
  }
  return bracket
}

export type DoubleBracket = {
  upper: KnockoutTie[][]
  lower: KnockoutTie[][]
  /** The grand final, and its replay when the lower-bracket team won the first. */
  final: KnockoutTie[]
  /** `null`: nobody is left; `undefined`: not decided yet. */
  champion: TeamId | null | undefined
}

/**
 * A double elimination: the upper bracket is a knockout; each round's losers
 * drop into the lower bracket, in reverse order every other round so they do
 * not meet again at once; the two brackets' winners play the grand final.
 */
export function doubleEliminationOf(
  stage: DoubleEliminationStage,
  entrants: readonly TeamId[],
  games: readonly Match[],
  context: Context,
): DoubleBracket {
  if (entrants.length < 2) return { upper: [], lower: [], final: [], champion: undefined }
  function inBracket(bracket: Bracket) {
    return games.filter(
      (match) => match.context.kind === 'competition' && match.context.bracket === bracket,
    )
  }
  const upper = bracketOf(
    {
      id: stage.id,
      name: stage.name,
      entries: stage.entries,
      seeding: stage.seeding,
      walkover: stage.walkover,
      kind: 'knockout',
      tie: stage.tie,
      final: stage.tie,
      thirdPlace: false,
    },
    entrants,
    inBracket('upper'),
    context,
  )
  const seeds = seeded(entrants, stage.seeding, bracketSize(entrants.length))
  const seedOf = new Map(seeds.map((id, index) => [id, index]))
  const lower: KnockoutTie[][] = []
  const lowerBuild = tieMaker(stage, inBracket('lower'), seedOf, context)
  const levels = upper.length
  if (levels >= 2) {
    let round = 1
    let current = pairsOf((upper[0] ?? []).map((tie) => tie.loser)).map(([a, b], index) =>
      lowerBuild(round, index, a, b, stage.tie),
    )
    lower.push(current)
    for (let level = 1; level < levels; level++) {
      round += 1
      const dropped = (upper[level] ?? []).map((tie) => tie.loser)
      const drop = level % 2 === 1 ? [...dropped].reverse() : dropped
      const from = current
      current = from.map((tie, index) =>
        lowerBuild(round, index, tie.winner, drop[index], stage.tie),
      )
      lower.push(current)
      if (level < levels - 1) {
        round += 1
        const winners = current.map((tie) => tie.winner)
        current = pairsOf(winners).map(([a, b], index) => lowerBuild(round, index, a, b, stage.tie))
        lower.push(current)
      }
    }
  }
  const top = upper.at(-1)?.[0]
  const upperChampion = top?.winner
  const lowerChampion = levels >= 2 ? lower.at(-1)?.[0]?.winner : top?.loser
  const finalBuild = tieMaker(stage, inBracket('final'), seedOf, context)
  const first = finalBuild(1, 0, upperChampion, lowerChampion, stage.final, { kept: true })
  const final = [first]
  let champion = first.winner
  if (
    stage.reset &&
    first.winner !== undefined &&
    first.winner !== null &&
    first.winner === lowerChampion &&
    upperChampion
  ) {
    const second = finalBuild(2, 0, upperChampion, lowerChampion, stage.final, { kept: true })
    final.push(second)
    champion = second.winner
  }
  return { upper, lower, final, champion }
}

/* ------------------------------- Round names ------------------------------ */

/** A knockout round, named by how many teams are left in it. */
export type KnockoutRoundKey = 'final' | 'semifinal' | 'quarterfinal' | 'roundOf16' | 'roundOf32'

/**
 * What a round of games is called. A table stage counts its rounds; a bracket
 * calls each round what it is ("Final", "Quartas de final"), so nobody reads
 * "Rodada 1" for a semifinal.
 */
export type RoundName =
  | { kind: 'round'; round: number }
  | { kind: 'knockout'; key: KnockoutRoundKey }
  /** The game between the two losing semifinalists. */
  | { kind: 'third' }
  /** A play-off cut short of its final, into a later stage: its rounds are counted. */
  | { kind: 'playoff'; round: number; rounds: number }
  /** A double elimination's upper bracket; `key` is missing past 32 teams. */
  | { kind: 'upper'; key: KnockoutRoundKey | undefined; round: number }
  | { kind: 'lower'; round: number }
  | { kind: 'grandFinal'; replay: boolean }

const byTeamsLeft: ReadonlyMap<number, KnockoutRoundKey> = new Map([
  [2, 'final'],
  [4, 'semifinal'],
  [8, 'quarterfinal'],
  [16, 'roundOf16'],
  [32, 'roundOf32'],
])

/**
 * The name of a round of a stage, from how many teams the stage has (its
 * entrants, or the places that will feed it) and where the game sits: its
 * round, its tie (the third-place game shares the final's round, at tie 1) and
 * its part of a double elimination. The one place a round is named.
 */
export function roundNameOf(
  stage: Stage,
  teams: number,
  place: { round: number; tie?: number | undefined; bracket?: Bracket | undefined },
): RoundName {
  const { round } = place
  switch (stage.kind) {
    case 'league':
    case 'groups':
    case 'swiss':
      return { kind: 'round', round }
    case 'knockout': {
      const size = bracketSize(teams)
      const total = Math.log2(size)
      const playing = Math.min(stage.rounds ?? total, total)
      if (playing < total) return { kind: 'playoff', round, rounds: playing }
      if (round === total && place.tie === 1 && stage.thirdPlace && total >= 2) {
        return { kind: 'third' }
      }
      const key = byTeamsLeft.get(size / 2 ** (round - 1))
      return key === undefined ? { kind: 'round', round } : { kind: 'knockout', key }
    }
    case 'doubleElimination':
      switch (place.bracket) {
        case 'lower':
          return { kind: 'lower', round }
        case 'final':
          return { kind: 'grandFinal', replay: round > 1 }
        case 'upper':
        case undefined:
          return {
            kind: 'upper',
            key: byTeamsLeft.get(bracketSize(teams) / 2 ** (round - 1)),
            round,
          }
      }
  }
}

/* ------------------------------ Bracket flow ------------------------------ */

/** Where one of a stage's teams comes from, before anyone knows who it is. */
export type EntrySlot =
  | { kind: 'registered'; teamId: TeamId }
  /** A place of a single table. */
  | { kind: 'place'; stageId: StageId; place: number }
  /** A place of one group, 0-based. */
  | { kind: 'groupPlace'; stageId: StageId; group: number; place: number }
  /** The `rank`-th best of the teams that finished at `place` in their group. */
  | { kind: 'bestOfPlace'; stageId: StageId; place: number; rank: number }
  /** The winner of a tie of a knockout stage's last round played. */
  | { kind: 'winner'; stageId: StageId; tie: number }

/** How many ties a knockout's last round played has, for `count` teams. */
function lastRoundTies(stage: Stage, count: number): number {
  if (stage.kind !== 'knockout' && stage.kind !== 'doubleElimination') return 0
  if (count < 2) return 0
  const size = bracketSize(count)
  const total = Math.log2(size)
  const playing = stage.kind === 'knockout' ? Math.min(stage.rounds ?? total, total) : total
  return size / 2 ** playing
}

/**
 * The places that feed a stage, in the order its entries name them: what a
 * bracket can show before the stages before it are over ("1o do Grupo A").
 * Withdrawals are not foreseen: once the teams are known, they are shown.
 */
export function entrySlotsOf(competition: Competition, stage: Stage, depth = 0): EntrySlot[] {
  const slots: EntrySlot[] = []
  for (const entry of stage.entries) {
    if (entry.kind === 'registered') {
      slots.push(
        ...competition.teams.map((team): EntrySlot => ({ kind: 'registered', teamId: team.id })),
      )
      continue
    }
    const source = competition.stages.find((row) => row.id === entry.stageId)
    if (source === undefined) continue
    switch (entry.kind) {
      case 'table':
        for (let place = entry.from; place <= entry.to; place++) {
          slots.push({ kind: 'place', stageId: entry.stageId, place })
        }
        break
      case 'groupPlaces': {
        const groups = source.kind === 'groups' ? source.groupCount : 1
        for (const place of [...entry.places].sort((a, b) => a - b)) {
          for (let group = 0; group < groups; group++) {
            slots.push(
              groups === 1
                ? { kind: 'place', stageId: entry.stageId, place }
                : { kind: 'groupPlace', stageId: entry.stageId, group, place },
            )
          }
        }
        break
      }
      case 'bestOfPlace':
        for (let rank = 1; rank <= entry.count; rank++) {
          slots.push({ kind: 'bestOfPlace', stageId: entry.stageId, place: entry.place, rank })
        }
        break
      case 'winners': {
        /* Stages only take from earlier ones; the depth guards a malformed format. */
        const fed = depth > 8 ? 0 : entrySlotsOf(competition, source, depth + 1).length
        for (let tie = 0; tie < lastRoundTies(source, fed); tie++) {
          slots.push({ kind: 'winner', stageId: entry.stageId, tie })
        }
        break
      }
    }
  }
  return slots
}

/** The part of a bracket a tie is in: a knockout's, or one of a double elimination's three. */
export type TiePart = 'knockout' | Bracket

export type TieRef = { part: TiePart; round: number; index: number }

/** Who fills one side of a tie. */
export type SideSource =
  | { kind: 'entry'; slot: EntrySlot }
  | { kind: 'winner'; of: TieRef }
  | { kind: 'loser'; of: TieRef }
  /** Nobody: the other side goes through. */
  | { kind: 'bye' }

/** A tie as the format draws it, whoever ends up in it. */
export type PlannedTie = TieRef & {
  third: boolean
  sides: readonly [SideSource, SideSource]
  /** Where its winner and its loser play next in this stage. */
  next: { winner?: TieRef; loser?: TieRef }
}

export type BracketPlan = {
  /** The parts in order; a knockout has one. Each part's rounds, in order. */
  parts: { part: TiePart; rounds: PlannedTie[][] }[]
}

function tieKey(ref: TieRef): string {
  return `${ref.part}/${String(ref.round)}/${String(ref.index)}`
}

/**
 * The shape of a bracket for `slots` teams, the same way `bracketOf` and
 * `doubleEliminationOf` build it: which place meets which in the first round,
 * and which tie each winner and loser goes on to. A tie that plays a grand
 * final again is in it when `replay` says it is due.
 */
export function bracketPlanOf(
  stage: BracketStage,
  slots: readonly EntrySlot[],
  options: { replay?: boolean } = {},
): BracketPlan {
  if (slots.length < 2) return { parts: [] }
  const size = bracketSize(slots.length)
  const total = Math.log2(size)
  const order = seedOrder(size)
  const seeds = seeded(slots, stage.seeding, size)
  const upperPart: TiePart = stage.kind === 'knockout' ? 'knockout' : 'upper'
  const playing = stage.kind === 'knockout' ? Math.min(stage.rounds ?? total, total) : total

  function entry(position: number | undefined): SideSource {
    const slot = position === undefined ? undefined : seeds[position]
    return slot === undefined ? { kind: 'bye' } : { kind: 'entry', slot }
  }
  function tie(
    part: TiePart,
    round: number,
    index: number,
    sides: readonly [SideSource, SideSource],
    third = false,
  ): PlannedTie {
    return { part, round, index, third, sides, next: {} }
  }

  const upper: PlannedTie[][] = []
  for (let round = 1; round <= playing; round++) {
    const count = size / 2 ** round
    const current: PlannedTie[] = []
    for (let index = 0; index < count; index++) {
      current.push(
        tie(
          upperPart,
          round,
          index,
          round === 1
            ? [entry(order[index * 2]), entry(order[index * 2 + 1])]
            : [
                { kind: 'winner', of: { part: upperPart, round: round - 1, index: index * 2 } },
                { kind: 'winner', of: { part: upperPart, round: round - 1, index: index * 2 + 1 } },
              ],
        ),
      )
    }
    const isFinal = round === total && playing === total
    if (stage.kind === 'knockout' && isFinal && stage.thirdPlace && total >= 2) {
      current.push(
        tie(
          upperPart,
          round,
          1,
          [
            { kind: 'loser', of: { part: upperPart, round: round - 1, index: 0 } },
            { kind: 'loser', of: { part: upperPart, round: round - 1, index: 1 } },
          ],
          true,
        ),
      )
    }
    upper.push(current)
  }
  const parts: BracketPlan['parts'] = [{ part: upperPart, rounds: upper }]

  if (stage.kind === 'doubleElimination') {
    const lower: PlannedTie[][] = []
    const levels = upper.length
    if (levels >= 2) {
      let round = 1
      let current = Array.from({ length: (upper[0]?.length ?? 0) / 2 }, (_, index) =>
        tie('lower', round, index, [
          { kind: 'loser', of: { part: 'upper', round: 1, index: index * 2 } },
          { kind: 'loser', of: { part: 'upper', round: 1, index: index * 2 + 1 } },
        ]),
      )
      lower.push(current)
      for (let level = 1; level < levels; level++) {
        round += 1
        const dropping = upper[level]?.length ?? 0
        const from = current
        const thisRound = round
        current = from.map((_, index) =>
          tie('lower', thisRound, index, [
            { kind: 'winner', of: { part: 'lower', round: thisRound - 1, index } },
            {
              kind: 'loser',
              of: {
                part: 'upper',
                round: level + 1,
                index: level % 2 === 1 ? dropping - 1 - index : index,
              },
            },
          ]),
        )
        lower.push(current)
        if (level < levels - 1) {
          round += 1
          const pairRound = round
          current = Array.from({ length: Math.ceil(current.length / 2) }, (_, index) =>
            tie('lower', pairRound, index, [
              { kind: 'winner', of: { part: 'lower', round: pairRound - 1, index: index * 2 } },
              { kind: 'winner', of: { part: 'lower', round: pairRound - 1, index: index * 2 + 1 } },
            ]),
          )
          lower.push(current)
        }
      }
    }
    const top: TieRef = { part: 'upper', round: levels, index: 0 }
    const lowerTop: SideSource =
      levels >= 2
        ? { kind: 'winner', of: { part: 'lower', round: lower.length, index: 0 } }
        : { kind: 'loser', of: top }
    const finals = [tie('final', 1, 0, [{ kind: 'winner', of: top }, lowerTop])]
    if (options.replay === true) {
      finals.push(tie('final', 2, 0, [{ kind: 'winner', of: top }, lowerTop]))
    }
    parts.push(
      { part: 'lower', rounds: lower },
      { part: 'final', rounds: finals.map((row) => [row]) },
    )
  }

  /* Each feed read backwards: where a tie's winner and loser go. */
  const byKey = new Map(
    parts.flatMap(({ rounds }) => rounds.flat()).map((row) => [tieKey(row), row] as const),
  )
  for (const planned of byKey.values()) {
    /* The replay is fed by the same two as the first grand final: the first one is "next". */
    if (planned.part === 'final' && planned.round > 1) continue
    for (const side of planned.sides) {
      if (side.kind !== 'winner' && side.kind !== 'loser') continue
      const source = byKey.get(tieKey(side.of))
      if (source === undefined) continue
      const ref = { part: planned.part, round: planned.round, index: planned.index }
      source.next =
        side.kind === 'winner' ? { ...source.next, winner: ref } : { ...source.next, loser: ref }
    }
  }
  return { parts }
}

/**
 * Who a stage sends on, as the later stages' entries name it: each later stage
 * fed by this one, with the entries that read from it.
 */
export function stageDestinations(
  stages: readonly Stage[],
  stageId: StageId,
): { stage: Stage; entries: Entry[] }[] {
  return stages.flatMap((stage) => {
    const entries = stage.entries.filter(
      (entry) => entry.kind !== 'registered' && entry.stageId === stageId,
    )
    return entries.length === 0 ? [] : [{ stage, entries }]
  })
}

/* ---------------------------------- Stages -------------------------------- */

export type StageState = {
  stage: Stage
  /** `undefined` while an earlier stage has not decided who plays here. */
  entrants: TeamId[] | undefined
  /** Every result is in and nothing more is due. */
  complete: boolean
  /** One table for a league or a Swiss stage; one per group. */
  tables: { teamIds: TeamId[]; rows: TableRow[] }[]
  /** A knockout's rounds, or a double elimination's upper bracket. */
  bracket: KnockoutTie[][]
  /** A double elimination's lower bracket. */
  lower: KnockoutTie[][]
  /** A double elimination's grand final, and its replay. */
  grandFinal: KnockoutTie[]
  /** A Swiss stage: who had no opponent in each round, 0-based. */
  byes: (TeamId | undefined)[]
  /** Rounds a Swiss stage will play. */
  swissRounds: number
  fixtures: Fixture[]
}

const emptyState = { tables: [], bracket: [], lower: [], grandFinal: [], byes: [], swissRounds: 0 }

export type ChampionshipView = {
  stages: StageState[]
  /** Every game the format says should exist now. */
  fixtures: Fixture[]
  outcomes: ReadonlyMap<MatchId, GameOutcome>
  withdrawn: ReadonlySet<TeamId>
  champion: TeamId | undefined
}

/** A stage's games that count: not discarded, and not abandoned to be replayed. */
function stageGames(stage: Stage, matches: readonly Match[], events: EventsByMatch): Match[] {
  return matches.filter(
    (match) =>
      match.status !== 'discarded' &&
      match.context.kind === 'competition' &&
      match.context.stageId === stage.id &&
      !isReplayed(events.get(match.id) ?? noEvents),
  )
}

function cardsOf(games: readonly Match[], events: EventsByMatch) {
  const cards = new Map<TeamId, { reds: number; yellows: number }>()
  for (const match of games) {
    for (const event of events.get(match.id) ?? noEvents) {
      if (event.type !== 'card' || event.status !== 'official') continue
      const row = cards.get(event.teamId) ?? { reds: 0, yellows: 0 }
      /* Only the game's own colours count; a group's blue or green card is not a yellow. */
      if (event.card === 'red') row.reds += 1
      else if (event.card === 'yellow') row.yellows += 1
      cards.set(event.teamId, row)
    }
  }
  return cards
}

function lotsOf(rulings: readonly Ruling[], stageId: StageId, group: number | undefined) {
  return standingRulings(rulings).flatMap((ruling) =>
    ruling.body.kind === 'lots' &&
    ruling.body.stageId === stageId &&
    (ruling.body.group ?? 0) === (group ?? 0)
      ? [ruling.body.order]
      : [],
  )
}

function adjustmentsOf(rulings: readonly Ruling[], stageId: StageId): Map<TeamId, number> {
  const adjustments = new Map<TeamId, number>()
  for (const ruling of standingRulings(rulings)) {
    if (ruling.body.kind !== 'points' || ruling.body.stageId !== stageId) continue
    adjustments.set(
      ruling.body.teamId,
      (adjustments.get(ruling.body.teamId) ?? 0) + ruling.body.points,
    )
  }
  return adjustments
}

function entrantsOf(
  entries: readonly Entry[],
  competition: Competition,
  done: readonly StageState[],
  rulings: readonly Ruling[],
): TeamId[] | undefined {
  const teams: TeamId[] = []
  for (const entry of entries) {
    if (entry.kind === 'registered') {
      teams.push(...competition.teams.map((team) => team.id))
      continue
    }
    const source = done.find((state) => state.stage.id === entry.stageId)
    if (!source?.complete) return undefined
    switch (entry.kind) {
      case 'table': {
        const rows = source.tables[0]?.rows ?? []
        if (!placesSettled(rows, entry.from, entry.to)) return undefined
        teams.push(...rows.slice(entry.from - 1, entry.to).map((row) => row.teamId))
        break
      }
      case 'groupPlaces': {
        const last = Math.max(...entry.places)
        for (const place of [...entry.places].sort((a, b) => a - b)) {
          for (const { rows } of source.tables) {
            if (!placesSettled(rows, 1, last)) return undefined
            const row = rows[place - 1]
            if (row && !row.withdrawn) teams.push(row.teamId)
          }
        }
        break
      }
      case 'bestOfPlace': {
        if (source.stage.kind !== 'groups') return undefined
        const candidates = source.tables.flatMap(({ rows }) => {
          const row = rows[entry.place - 1]
          return row && !row.withdrawn && placesSettled(rows, entry.place, entry.place) ? [row] : []
        })
        if (candidates.length < source.tables.length) return undefined
        /* Across groups there is no head-to-head: points, goal difference, goals, then lots. */
        const drawn = lotsOf(rulings, entry.stageId, undefined)
          .filter((lot) => candidates.every((row) => lot.includes(row.teamId)))
          .at(-1)
        const across = [...candidates].sort(
          (a, b) =>
            b.points - a.points ||
            b.goalDifference - a.goalDifference ||
            b.goalsFor - a.goalsFor ||
            (drawn ? drawn.indexOf(a.teamId) - drawn.indexOf(b.teamId) : 0),
        )
        const cut = across[entry.count - 1]
        const next = across[entry.count]
        if (
          !drawn &&
          cut?.points === next?.points &&
          cut?.goalDifference === next?.goalDifference &&
          cut?.goalsFor === next?.goalsFor &&
          next !== undefined
        ) {
          return undefined
        }
        teams.push(...across.slice(0, entry.count).map((row) => row.teamId))
        break
      }
      case 'winners': {
        const last = source.bracket.at(-1) ?? []
        teams.push(
          ...last.filter((tie) => !tie.third).flatMap((tie) => (tie.winner ? [tie.winner] : [])),
        )
        break
      }
    }
  }
  return teams
}

function tableStageState(
  stage: ManualStage,
  entrants: TeamId[],
  matches: readonly Match[],
  outcomes: ReadonlyMap<MatchId, GameOutcome>,
  context: Context & { rulings: readonly Ruling[] },
): StageState {
  const games = stageGames(stage, matches, context.events)
  const groups =
    stage.kind === 'groups'
      ? drawGroups(entrants, stage.groupCount, stage.seeding)
      : [seeded(entrants, stage.seeding, entrants.length)]
  const paired = stage.kind === 'groups' && stage.opponents === 'paired'
  const fixtures = paired
    ? pairedFixtures(stage, groups)
    : groups.flatMap((teamIds, group) => {
        const firstTurn = Math.max(
          1,
          teamIds.length % 2 === 0 ? teamIds.length - 1 : teamIds.length,
        )
        return rounds(
          teamIds,
          stage.legs,
          stage.kind === 'league' ? stage.gamesEach : undefined,
        ).flatMap((round, roundIndex) =>
          round.map((pairing, tie): Fixture => {
            const place = {
              stageId: stage.id,
              round: roundIndex + 1,
              tie,
              ...(stage.kind === 'groups' ? { group } : {}),
              /* The first game of a pair has one key in both shapes, so changing legs keeps it. */
              ...(stage.legs === 2 && roundIndex >= firstTurn ? { leg: 2 as const } : {}),
            }
            const key = fixtureKey({ ...place, pair: [pairing.home, pairing.away] })
            return { key, ...place, home: pairing.home, away: pairing.away }
          }),
        )
      })
  const adjustments = adjustmentsOf(context.rulings, stage.id)
  const cards = cardsOf(games, context.events)
  const counted = games.flatMap((match) => {
    const outcome = outcomes.get(match.id)
    return outcome && outcome !== 'annulled' ? [{ match, result: outcome }] : []
  })
  const field = new Map(
    tableOf(entrants, counted, stage, { adjustments }).map((row) => [row.teamId, row.points]),
  )
  const tables = groups.map((teamIds, group) => {
    const ids = new Set(teamIds)
    const played = counted.filter(({ match }) => {
      if (stage.kind === 'league') return true
      if (paired) return ids.has(match.homeTeamId) || ids.has(match.awayTeamId)
      const groupOf = match.context.kind === 'competition' ? match.context.group : undefined
      return (
        ids.has(match.homeTeamId) &&
        ids.has(match.awayTeamId) &&
        (groupOf === undefined || groupOf === group)
      )
    })
    return {
      teamIds,
      rows: tableOf(teamIds, played, stage, {
        adjustments,
        cards,
        field,
        withdrawn: context.withdrawn,
        lots: lotsOf(context.rulings, stage.id, stage.kind === 'groups' ? group : undefined),
      }),
    }
  })
  const complete =
    fixtures.every((fixture) => hasGame(matches, fixture.key, context.events)) &&
    games.every((match) => outcomes.get(match.id) !== undefined)
  return { ...emptyState, stage, entrants, complete, tables, fixtures }
}

/** Whether a fixture has a game that counts. */
function hasGame(matches: readonly Match[], key: string, events: EventsByMatch): boolean {
  return matches.some(
    (match) =>
      match.context.kind === 'competition' &&
      match.context.fixture === key &&
      match.status !== 'discarded' &&
      !isReplayed(events.get(match.id) ?? noEvents),
  )
}

/**
 * Group A against group B, C against D: in each round every team of one
 * group meets one of the other, until all have met; the return games follow.
 */
function pairedFixtures(stage: ManualStage, groups: readonly TeamId[][]): Fixture[] {
  const fixtures: Fixture[] = []
  for (let pairOfGroups = 0; pairOfGroups * 2 + 1 < groups.length; pairOfGroups++) {
    const a = groups[pairOfGroups * 2] ?? []
    const b = groups[pairOfGroups * 2 + 1] ?? []
    const size = Math.max(a.length, b.length)
    for (let turn = 0; turn < stage.legs; turn++) {
      for (let round = 0; round < size; round++) {
        let tie = 0
        for (let index = 0; index < size; index++) {
          const first = a[index]
          const second = b[(index + round) % size]
          if (!first || !second) continue
          const flip = (index + round + turn) % 2 === 1
          const home = flip ? second : first
          const away = flip ? first : second
          const place = {
            stageId: stage.id,
            round: turn * size + round + 1,
            tie,
            ...(turn === 1 ? { leg: 2 as const } : {}),
          }
          fixtures.push({
            key: fixtureKey({ ...place, pairOfGroups, pair: [home, away] }),
            ...place,
            home,
            away,
          })
          tie += 1
        }
      }
    }
  }
  return fixtures
}

/**
 * Pairs a Swiss round from the table, best first: each team meets the best
 * team below it it has not met, backing up when the rest cannot be paired.
 * With an odd count, the lowest-placed team without a bye rests.
 */
export function pairSwiss(
  ranked: readonly TeamId[],
  met: ReadonlySet<string>,
  hadBye: ReadonlySet<TeamId>,
  homes: ReadonlyMap<TeamId, number>,
): { pairings: Pairing[]; bye: TeamId | undefined } {
  let list = [...ranked]
  let bye: TeamId | undefined
  if (list.length % 2 === 1) {
    bye = [...list].reverse().find((id) => !hadBye.has(id)) ?? list.at(-1)
    list = list.filter((id) => id !== bye)
  }
  let budget = 50_000
  function search(rest: readonly TeamId[]): [TeamId, TeamId][] | undefined {
    const [first, ...others] = rest
    if (first === undefined) return []
    for (const other of others) {
      budget -= 1
      if (budget < 0) return undefined
      if (met.has(pairKey(first, other))) continue
      const tail = search(others.filter((id) => id !== other))
      if (tail) return [[first, other], ...tail]
    }
    return undefined
  }
  /* When every pairing repeats a game, the table order pairs them anyway. */
  const found =
    search(list) ?? pairsOf(list).flatMap(([a, b]): [TeamId, TeamId][] => (a && b ? [[a, b]] : []))
  const pairings = found.map(([better, worse]) =>
    (homes.get(worse) ?? 0) < (homes.get(better) ?? 0)
      ? { home: worse, away: better }
      : { home: better, away: worse },
  )
  return { pairings, bye }
}

function pairKey(a: TeamId, b: TeamId): string {
  return a < b ? `${a}~${b}` : `${b}~${a}`
}

/**
 * A Swiss stage, round by round. A round with a played game is frozen and
 * read from its games; the next one is paired from the table once the round
 * before it is complete, and re-paired while none of its games is played.
 */
function swissStageState(
  stage: SwissStage,
  entrants: TeamId[],
  matches: readonly Match[],
  outcomes: ReadonlyMap<MatchId, GameOutcome>,
  context: Context & { rulings: readonly Ruling[] },
): StageState {
  const games = stageGames(stage, matches, context.events)
  const order = seeded(entrants, stage.seeding, entrants.length)
  const total = Math.max(
    1,
    Math.min(stage.rounds, order.length % 2 === 0 ? order.length - 1 : order.length),
  )
  const adjustments = adjustmentsOf(context.rulings, stage.id)
  const cards = cardsOf(games, context.events)
  const met = new Set<string>()
  const homes = new Map<TeamId, number>()
  const byeCount = new Map<TeamId, number>()
  const byes: (TeamId | undefined)[] = []
  const fixtures: Fixture[] = []
  function counted(upTo: number): Game[] {
    return games.flatMap((match) => {
      const outcome = outcomes.get(match.id)
      const round = match.context.kind === 'competition' ? match.context.round : 0
      return round <= upTo && outcome && outcome !== 'annulled' ? [{ match, result: outcome }] : []
    })
  }
  function table(upTo: number): TableRow[] {
    return tableOf(order, counted(upTo), stage, {
      adjustments,
      cards,
      byes: byeCount,
      withdrawn: context.withdrawn,
      lots: lotsOf(context.rulings, stage.id, undefined),
    })
  }
  let complete = false
  for (let round = 1; round <= total; round++) {
    const own = games.filter(
      (match) => match.context.kind === 'competition' && match.context.round === round,
    )
    const frozen = own.some((match) => isPlayed(match, context.events.get(match.id) ?? noEvents))
    let pairings: (Pairing & { key?: string })[]
    let bye: TeamId | undefined
    if (frozen) {
      pairings = own.map((match) => ({
        home: match.homeTeamId,
        away: match.awayTeamId,
        ...(match.context.kind === 'competition' && match.context.fixture !== undefined
          ? { key: match.context.fixture }
          : {}),
      }))
      const playing = new Set(pairings.flatMap((pairing) => [pairing.home, pairing.away]))
      const resting = order.filter((id) => !playing.has(id) && !context.withdrawn.has(id))
      bye = resting.length === 1 ? resting[0] : undefined
    } else {
      const ranked = table(round - 1)
        .filter((row) => !row.withdrawn)
        .map((row) => row.teamId)
      ;({ pairings, bye } = pairSwiss(ranked, met, new Set(byeCount.keys()), homes))
    }
    pairings.forEach((pairing, tie) => {
      met.add(pairKey(pairing.home, pairing.away))
      homes.set(pairing.home, (homes.get(pairing.home) ?? 0) + 1)
      const place = { stageId: stage.id, round, tie }
      fixtures.push({
        key: pairing.key ?? fixtureKey(place),
        ...place,
        home: pairing.home,
        away: pairing.away,
      })
    })
    byes.push(bye)
    if (bye) byeCount.set(bye, (byeCount.get(bye) ?? 0) + 1)
    const due = fixtures.filter((fixture) => fixture.round === round)
    const done =
      due.every((fixture) =>
        own.some(
          (match) =>
            match.homeTeamId === fixture.home &&
            match.awayTeamId === fixture.away &&
            outcomes.get(match.id) !== undefined,
        ),
      ) && own.every((match) => outcomes.get(match.id) !== undefined)
    if (round === total) complete = done
    if (!done) break
  }
  return {
    ...emptyState,
    stage,
    entrants,
    complete,
    tables: [{ teamIds: order, rows: table(total) }],
    byes,
    swissRounds: total,
    fixtures,
  }
}

/** The fixtures of a bracket's ties whose teams are known. */
function tieFixtures(
  stageId: StageId,
  ties: readonly KnockoutTie[],
  withdrawn: ReadonlySet<TeamId>,
  bracket?: Bracket,
): Fixture[] {
  return ties.flatMap((tie): Fixture[] => {
    const { home, away } = tie
    if (!home || !away || withdrawn.has(home) || withdrawn.has(away)) return []
    return legsOf(tie.rule, home, away).map((plan) => {
      const place = {
        stageId,
        round: tie.round,
        tie: tie.index,
        ...(tie.rule.legs === 2 ? { leg: plan.leg } : {}),
        ...(bracket === undefined ? {} : { bracket }),
      }
      return { key: fixtureKey(place), ...place, home: plan.home, away: plan.away }
    })
  })
}

function doubleStageState(
  stage: DoubleEliminationStage,
  entrants: TeamId[],
  matches: readonly Match[],
  context: Context,
): StageState {
  const double = doubleEliminationOf(
    stage,
    entrants,
    stageGames(stage, matches, context.events),
    context,
  )
  const fixtures = [
    ...tieFixtures(stage.id, double.upper.flat(), context.withdrawn, 'upper'),
    ...tieFixtures(stage.id, double.lower.flat(), context.withdrawn, 'lower'),
    ...tieFixtures(stage.id, double.final, context.withdrawn, 'final'),
  ]
  return {
    ...emptyState,
    stage,
    entrants,
    complete: double.champion !== undefined,
    bracket: double.upper,
    lower: double.lower,
    grandFinal: double.final,
    fixtures,
  }
}

function knockoutStageState(
  stage: KnockoutStage,
  entrants: TeamId[],
  matches: readonly Match[],
  context: Context,
): StageState {
  const bracket = bracketOf(stage, entrants, stageGames(stage, matches, context.events), context)
  const fixtures = tieFixtures(stage.id, bracket.flat(), context.withdrawn)
  const complete =
    bracket.length > 0 && bracket.every((round) => round.every((tie) => tie.winner !== undefined))
  return { ...emptyState, stage, entrants, complete, bracket, fixtures }
}

/**
 * The whole championship now. Stages are resolved in order, each from the
 * ones before it: a stage whose teams are not decided yet has no entrants and
 * no fixtures.
 */
export function championshipOf(
  competition: Competition,
  matches: readonly Match[],
  events: EventsByMatch,
  rulings: readonly Ruling[],
): ChampionshipView {
  const own = matches.filter(
    (match) =>
      match.context.kind === 'competition' && match.context.competitionId === competition.id,
  )
  const standing = rulings.filter((ruling) => ruling.competitionId === competition.id)
  const gone = resolveWithdrawals(standing, own, events)
  const withdrawn = new Set(gone.keys())
  const context = { events, gone, withdrawn, rulings: standing }

  const outcomes = new Map<MatchId, GameOutcome>()
  for (const match of own) {
    const stage = competition.stages.find(
      (row) => match.context.kind === 'competition' && row.id === match.context.stageId,
    )
    if (!stage) continue
    outcomes.set(match.id, outcomeOf(match, events.get(match.id) ?? noEvents, stage.walkover, gone))
  }

  const stages: StageState[] = []
  for (const stage of competition.stages) {
    const entrants = entrantsOf(stage.entries, competition, stages, standing)
    if (!entrants) {
      stages.push({ ...emptyState, stage, entrants: undefined, complete: false, fixtures: [] })
      continue
    }
    stages.push(stageState(stage, entrants, own, outcomes, context))
  }

  return {
    stages,
    fixtures: stages.flatMap((state) => state.fixtures),
    outcomes,
    withdrawn,
    champion: championOf(stages),
  }
}

function stageState(
  stage: Stage,
  entrants: TeamId[],
  matches: readonly Match[],
  outcomes: ReadonlyMap<MatchId, GameOutcome>,
  context: Context & { rulings: readonly Ruling[] },
): StageState {
  switch (stage.kind) {
    case 'league':
    case 'groups':
      return tableStageState(stage, entrants, matches, outcomes, context)
    case 'swiss':
      return swissStageState(stage, entrants, matches, outcomes, context)
    case 'knockout':
      return knockoutStageState(stage, entrants, matches, context)
    case 'doubleElimination':
      return doubleStageState(stage, entrants, matches, context)
  }
}

/** The winner of the last stage, once it is decided beyond doubt. */
function championOf(stages: readonly StageState[]): TeamId | undefined {
  const last = stages.at(-1)
  if (!last?.complete) return undefined
  switch (last.stage.kind) {
    case 'knockout': {
      const final = last.bracket.at(-1)?.find((tie) => !tie.third)
      const total = Math.log2(bracketSize(last.entrants?.length ?? 2))
      if ((last.stage.rounds ?? total) < total) return undefined
      return final?.winner ?? undefined
    }
    case 'doubleElimination':
      return last.grandFinal.at(-1)?.winner ?? undefined
    case 'league':
    case 'groups':
    case 'swiss': {
      if (last.tables.length !== 1) return undefined
      const top = last.tables[0]?.rows[0]
      return top && !top.tied && !top.withdrawn ? top.teamId : undefined
    }
  }
}

/* ------------------------------ Reconciliation ---------------------------- */

/** What the server does to make the stored games match the format, after any change. */
export type Reconciliation = {
  /** Fixtures that have no game yet. */
  create: Match[]
  /** Unplayed engine-paired games (brackets, Swiss) whose teams changed with an earlier result. */
  repair: Match[]
  /** Unplayed engine games the format no longer wants, set aside so they can come back. */
  shelve: Match[]
  /** Games set aside earlier that the format wants again. */
  unshelve: Match[]
}

/**
 * The difference between the games that exist and the fixtures due. Games
 * that were played are never touched: a played knockout game that no longer
 * fits its tie stays as it is, and the tie gets a new game.
 */
export function reconcile(
  competition: Competition,
  matches: readonly Match[],
  events: EventsByMatch,
  view: ChampionshipView,
): Reconciliation {
  const own = matches.filter(
    (match) =>
      match.context.kind === 'competition' && match.context.competitionId === competition.id,
  )
  const byFixture = new Map<string, Match[]>()
  for (const match of own) {
    if (match.context.kind !== 'competition' || match.context.fixture === undefined) continue
    byFixture.set(match.context.fixture, [...(byFixture.get(match.context.fixture) ?? []), match])
  }
  /* Stages the engine pairs: an unplayed game follows the pairing when it changes. */
  const paired = new Set(
    competition.stages.filter((stage) => !isManualStage(stage)).map((stage) => stage.id),
  )
  const result: Reconciliation = { create: [], repair: [], shelve: [], unshelve: [] }
  const due = new Set(view.fixtures.map((fixture) => fixture.key))

  for (const fixture of view.fixtures) {
    const games = byFixture.get(fixture.key) ?? []
    const fits = games.find(
      (match) =>
        match.homeTeamId === fixture.home &&
        match.awayTeamId === fixture.away &&
        !isReplayed(events.get(match.id) ?? noEvents),
    )
    if (fits) {
      if (
        fits.status === 'discarded' &&
        fits.context.kind === 'competition' &&
        fits.context.shelved
      ) {
        const context = { ...fits.context }
        delete context.shelved
        result.unshelve.push({ ...fits, status: 'scheduled', context })
      }
      continue
    }
    /* A league or group game re-paired by hand is the organizer's choice: it stays. */
    if (
      !paired.has(fixture.stageId) &&
      games.some((match) => !isReplayed(events.get(match.id) ?? noEvents))
    )
      continue
    const open = games.find(
      (match) => !isPlayed(match, events.get(match.id) ?? noEvents) && match.status !== 'discarded',
    )
    if (open) {
      result.repair.push({ ...open, homeTeamId: fixture.home, awayTeamId: fixture.away })
      continue
    }
    const base = `${competition.id}.${fixture.key}`
    const id = games.length === 0 ? base : `${base}~${String(games.length + 1)}`
    result.create.push({
      id: MatchId.parse(id),
      context: {
        kind: 'competition',
        competitionId: competition.id,
        stageId: fixture.stageId,
        round: fixture.round,
        fixture: fixture.key,
        ...(fixture.group === undefined ? {} : { group: fixture.group }),
        ...(fixture.tie === undefined ? {} : { tie: fixture.tie }),
        ...(fixture.leg === undefined ? {} : { leg: fixture.leg }),
        ...(fixture.bracket === undefined ? {} : { bracket: fixture.bracket }),
      },
      homeTeamId: fixture.home,
      awayTeamId: fixture.away,
      status: 'scheduled',
    })
  }

  for (const [key, games] of byFixture) {
    if (due.has(key)) continue
    for (const match of games) {
      if (match.status === 'discarded' || isPlayed(match, events.get(match.id) ?? noEvents))
        continue
      if (match.context.kind !== 'competition') continue
      result.shelve.push({
        ...match,
        status: 'discarded',
        context: { ...match.context, shelved: true },
      })
    }
  }
  return result
}

/**
 * Played games that count nowhere in this view: their stage is gone, or they
 * belong to no tie of a knockout any more (its legs or entries changed). A
 * format change that adds to them is refused: played games are facts.
 */
export function uncountedGames(
  competition: Competition,
  matches: readonly Match[],
  events: EventsByMatch,
  view: ChampionshipView,
): MatchId[] {
  const inTies = new Set(
    view.stages.flatMap((state) =>
      [...state.bracket.flat(), ...state.lower.flat(), ...state.grandFinal].flatMap((tie) =>
        tie.legs.flatMap((leg) => (leg ? [leg.id] : [])),
      ),
    ),
  )
  return matches.flatMap((match) => {
    if (match.context.kind !== 'competition' || match.context.competitionId !== competition.id)
      return []
    const log = events.get(match.id) ?? noEvents
    if (match.status === 'discarded' || isReplayed(log) || !isPlayed(match, log)) return []
    const { stageId } = match.context
    const stage = competition.stages.find((row) => row.id === stageId)
    if (!stage) return [match.id]
    switch (stage.kind) {
      case 'knockout':
      case 'doubleElimination':
        return inTies.has(match.id) ? [] : [match.id]
      case 'swiss':
      case 'league':
      case 'groups':
        return []
    }
  })
}
