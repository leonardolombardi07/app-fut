import {
  championshipOf,
  isPlayed,
  reconcile,
  uncountedGames,
  type ChampionshipView,
  type KnockoutTie,
} from './championship'
import {
  WithdrawalRule,
  defaultSettings,
  type Competition,
  type Ruling,
  type Stage,
} from './competition'
import {
  CompetitionId,
  Instant,
  MatchEventId,
  PlayerId,
  RulingId,
  TeamId,
  LocalDateTime,
  type MatchId,
} from './ids'
import { emptyLineup } from './lineup'
import { MatchEvent, type Match } from './match'

/*
 * A championship played to its end with random results, as the server and an
 * organizer would: the engine creates games after every change, results come
 * in any order, and the organizer records penalties and draws lots when the
 * format waits on them. A format built by hand must finish it
 * (`formatFinishes`) before it can be created; every preset does.
 */

export type SimulationOptions = {
  seed: number
  /** W.O.s, a withdrawal, a voided goal and abandoned games along the way. */
  disrupt: boolean
  /** A format change once about a third of the games are played: refused if it would orphan one. */
  change?: (stages: readonly Stage[], view: ChampionshipView) => Stage[] | undefined
  /** Gives up after this many steps. */
  steps?: number
}

export type Simulation = {
  view: ChampionshipView
  matches: Match[]
  /** Games that count: not discarded. */
  games: number
  /** Whether the format change, if any, was applied. */
  changed: boolean
  /** Broken promises: a second pass that adds games, or a played game that changed. */
  violations: string[]
}

const at = Instant.parse('2026-12-01T21:00:00.000Z')
const organizer = PlayerId.parse('simulation')

/** A championship of `teams` numbered teams with these stages, to try a format on. */
export function trialCompetition(stages: readonly Stage[], teams: number): Competition {
  return {
    id: CompetitionId.parse('trial'),
    name: 'Trial',
    format: 'society',
    startsAt: LocalDateTime.parse('2026-12-01T00:00'),
    endsAt: LocalDateTime.parse('2027-11-30T23:59'),
    status: 'running',
    stages: [...stages],
    teams: Array.from({ length: teams }, (_, index) => ({
      id: TeamId.parse(`t${String(index + 1).padStart(2, '0')}`),
      name: `Team ${String(index + 1)}`,
      lineup: emptyLineup(7),
      order: Math.min(index, 99),
      cardOrder: [],
    })),
    playersPerTeam: 7,
    ...defaultSettings,
  }
}

/** Whether a format finishes with one champion for this many teams, over a few random runs. */
export function formatFinishes(stages: readonly Stage[], teams: number): boolean {
  const competition = trialCompetition(stages, teams)
  return [1, 2, 3].every((seed) => {
    const run = simulateChampionship(competition, { seed: seed * 7919 + teams, disrupt: false })
    return run.view.champion !== undefined && run.violations.length === 0
  })
}

function generator(seed: number): () => number {
  let state = seed >>> 0
  return function next() {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0
    return state / 4_294_967_296
  }
}

export function simulateChampionship(start: Competition, options: SimulationOptions): Simulation {
  const random = generator(options.seed)
  let competition = start
  const matches = new Map<MatchId, Match>()
  const events = new Map<MatchId, MatchEvent[]>()
  const rulings: Ruling[] = []
  const played = new Map<MatchId, string>()
  const violations: string[] = []
  let sequence = 0
  let changed = false

  function view(): ChampionshipView {
    return championshipOf(competition, [...matches.values()], events, rulings)
  }
  function sync(): number {
    const next = reconcile(competition, [...matches.values()], events, view())
    const touched = [...next.create, ...next.repair, ...next.shelve, ...next.unshelve]
    for (const match of touched) matches.set(match.id, match)
    return touched.length
  }
  function signature(match: Match): string {
    const ids = (events.get(match.id) ?? []).map((entry) => entry.id).join(',')
    return `${match.homeTeamId}-${match.awayTeamId}-${match.status}-${ids}`
  }
  function log(match: Match, body: Record<string, unknown>): MatchEvent {
    sequence += 1
    const entry = MatchEvent.parse({
      id: MatchEventId.parse(`sim${String(sequence)}`),
      matchId: match.id,
      at,
      seq: sequence,
      recordedBy: organizer,
      source: 'admin',
      status: 'official',
      ...body,
    })
    events.set(match.id, [...(events.get(match.id) ?? []), entry])
    return entry
  }
  function rule(body: Ruling['body']): void {
    sequence += 1
    rulings.push({
      id: RulingId.parse(`simr${String(sequence)}`),
      competitionId: competition.id,
      at,
      by: organizer,
      reason: 'simulation',
      body,
    })
  }
  function remember(match: Match): void {
    const stored = matches.get(match.id)
    if (stored) played.set(match.id, signature(stored))
  }

  function play(match: Match): void {
    const roll = random()
    if (options.disrupt && roll < 0.04) {
      const absent = random() < 0.1 ? 'both' : random() < 0.5 ? 'home' : 'away'
      log(match, { type: 'walkover', absent })
      remember(match)
      return
    }
    const goals = Math.floor(random() * 6)
    for (let goal = 0; goal < goals; goal++) {
      log(match, { type: 'goal', teamId: random() < 0.5 ? match.homeTeamId : match.awayTeamId })
    }
    if (random() < 0.08) {
      log(match, { type: 'card', teamId: match.homeTeamId, playerId: organizer, card: 'red' })
    }
    matches.set(match.id, { ...match, status: 'finished' })
    if (options.disrupt && roll < 0.07) {
      /* Abandoned, then decided: replayed, or the score stands. */
      log(match, { type: 'abandoned', decision: 'pending' })
      log(match, { type: 'abandoned', decision: random() < 0.5 ? 'replay' : 'stands' })
    }
    remember(match)
  }

  function decide(ties: readonly KnockoutTie[]): boolean {
    let acted = false
    for (const tie of ties) {
      const last = tie.legs.at(-1)
      if (tie.aggregate && tie.winner === undefined && last && tie.home && tie.away) {
        log(last, { type: 'decider', teamId: random() < 0.5 ? tie.home : tie.away })
        remember(last)
        acted = true
      }
    }
    return acted
  }

  /** What an organizer does when the format waits: penalties, and lots for real ties. */
  function settle(): boolean {
    const current = view()
    let acted = false
    for (const state of current.stages) {
      acted = decide([...state.bracket.flat(), ...state.lower.flat(), ...state.grandFinal]) || acted
      if (!state.complete) continue
      state.tables.forEach(({ rows }, group) => {
        const ranks = new Map<number, TeamId[]>()
        for (const row of rows)
          if (row.tied) ranks.set(row.rank, [...(ranks.get(row.rank) ?? []), row.teamId])
        for (const order of ranks.values()) {
          rule({
            kind: 'lots',
            stageId: state.stage.id,
            ...(state.stage.kind === 'groups' ? { group } : {}),
            order: [...order].sort(() => random() - 0.5),
          })
          acted = true
        }
      })
      /* The best of a place across groups can be level too. */
      if (state.stage.kind === 'groups' && !acted) {
        const waiting = current.stages.some(
          (later) =>
            later.entrants === undefined &&
            later.stage.entries.some(
              (entry) => entry.kind === 'bestOfPlace' && entry.stageId === state.stage.id,
            ),
        )
        if (waiting) {
          rule({
            kind: 'lots',
            stageId: state.stage.id,
            order: competition.teams.map((team) => team.id).sort(() => random() - 0.5),
          })
          acted = true
        }
      }
    }
    return acted
  }

  let withdrew = !options.disrupt
  let voided = !options.disrupt
  const limit = options.steps ?? 5000
  for (let step = 0; step < limit; step++) {
    sync()
    if (sync() !== 0) violations.push('a second pass changed games')
    if (view().champion !== undefined) break

    if (options.change && !changed) {
      const total = [...matches.values()].filter((match) => match.status !== 'discarded').length
      if (played.size * 3 >= total && total > 0) {
        changed = true
        const after = options.change(competition.stages, view())
        if (after) {
          const before = uncountedGames(competition, [...matches.values()], events, view()).length
          const next = { ...competition, stages: after }
          const orphaned = uncountedGames(
            next,
            [...matches.values()],
            events,
            championshipOf(next, [...matches.values()], events, rulings),
          ).length
          if (orphaned <= before) competition = next
          else changed = false
        }
        continue
      }
    }
    if (!withdrew && random() < 0.01) {
      const team = competition.teams[Math.floor(random() * competition.teams.length)]
      const how = WithdrawalRule.options[Math.floor(random() * 3)]
      if (team && how) rule({ kind: 'withdrawal', teamId: team.id, rule: how })
      withdrew = true
      continue
    }
    /* Void a goal of an earlier game, after later games were played. */
    if (!voided && played.size > 6 && random() < 0.02) {
      const [id] = [...played.keys()]
      const match = id === undefined ? undefined : matches.get(id)
      const goal = (id === undefined ? [] : (events.get(id) ?? [])).find(
        (entry) => entry.type === 'goal' || entry.type === 'ownGoal',
      )
      if (goal && match) {
        log(match, { type: 'void', targetId: goal.id })
        remember(match)
      }
      voided = true
      continue
    }

    const open = [...matches.values()].filter(
      (match) => match.status === 'scheduled' && !isPlayed(match, events.get(match.id) ?? []),
    )
    if (open.length === 0) {
      if (!settle()) break
      continue
    }
    /* A matchday at a time, in any order: the format reacts once it is over. */
    const batch = 1 + Math.floor(random() * 8)
    for (let index = 0; index < batch && open.length > 0; index++) {
      const [match] = open.splice(Math.floor(random() * open.length), 1)
      if (match) play(match)
    }
    settle()
  }

  for (const [id, before] of played) {
    const match = matches.get(id)
    if (!match) violations.push(`played game ${id} went away`)
    else if (signature(match) !== before) violations.push(`played game ${id} changed`)
  }
  const all = [...matches.values()]
  return {
    view: view(),
    matches: all,
    games: all.filter((match) => match.status !== 'discarded').length,
    changed,
    violations,
  }
}
