import { type ChampionshipView, type KnockoutTie, type StageState } from './championship'
import { stageShape, type Stage } from './competition'
import { type TeamId } from './ids'
import { type Match } from './match'

/*
 * A championship's stages as the phases people follow: which is to come, which
 * is being played and how far, which is over and who it sent on. A projection
 * of the view (architecture.md section 11, "Phases"); nothing here is stored.
 */

export type PhaseStatus =
  /** An earlier stage has not decided who plays it. */
  | 'upcoming'
  /** Its teams are known and something is still due. */
  | 'running'
  | 'done'

export type Phase = {
  stage: Stage
  /** 0-based, in the format's order. */
  index: number
  /** What its view is: a table (league, groups, Swiss) or a bracket. */
  shape: 'table' | 'bracket'
  status: PhaseStatus
  /** Games with a result, of the games it has or will have. */
  played: number
  /**
   * Every game the stage takes to finish, as far as the format tells: a
   * bracket's later rounds and a Swiss stage's rounds to come are counted,
   * a second grand final is not until it is due.
   */
  total: number
  /**
   * Who came first, once it is over: the table's leader, each group's, the
   * bracket's winner. Empty while it runs, when the top is level, and for a
   * play-off that ends on several ties.
   */
  winners: TeamId[]
  /**
   * Who it sent to a later stage, in the order they enter it; for the last
   * stage, the champion. Empty until that is decided.
   */
  through: TeamId[]
  /**
   * The finishing order as far as the stage gives one, once it is over: a
   * single table's rows, a bracket's finalists then the third-place game's.
   * Groups have no order across them, so theirs is empty.
   */
  placing: TeamId[]
  last: boolean
}

/** The legs a tie is played over; none when a side has nobody. */
function tieGames(tie: KnockoutTie): number {
  return tie.home === null || tie.away === null ? 0 : tie.rule.legs
}

function totalOf(state: StageState, games: readonly Match[]): number {
  const stage = state.stage
  switch (stage.kind) {
    case 'league':
    case 'groups':
      return Math.max(games.length, state.fixtures.length)
    case 'swiss':
      return Math.max(games.length, stage.rounds * Math.floor((state.entrants?.length ?? 0) / 2))
    case 'knockout':
    case 'doubleElimination': {
      const ties = [...state.bracket.flat(), ...state.lower.flat(), ...state.grandFinal]
      return Math.max(
        games.length,
        ties.reduce((sum, tie) => sum + tieGames(tie), 0),
      )
    }
  }
}

function known(teamId: TeamId | null | undefined): TeamId[] {
  return teamId === null || teamId === undefined ? [] : [teamId]
}

function winnersOf(state: StageState): TeamId[] {
  switch (state.stage.kind) {
    case 'league':
    case 'groups':
    case 'swiss':
      return state.tables.flatMap(({ rows }) => {
        const top = rows.find((row) => !row.withdrawn)
        return top === undefined || top.tied ? [] : [top.teamId]
      })
    case 'knockout': {
      /* A play-off cut short by `rounds` ends on several ties: it has no one winner. */
      const finals = (state.bracket.at(-1) ?? []).filter((tie) => !tie.third)
      return finals.length === 1 ? known(finals[0]?.winner) : []
    }
    case 'doubleElimination':
      return known(state.grandFinal.at(-1)?.winner)
  }
}

function placingOf(state: StageState): TeamId[] {
  switch (state.stage.kind) {
    case 'league':
    case 'swiss':
    case 'groups':
      return state.tables.length === 1
        ? (state.tables[0]?.rows ?? []).filter((row) => !row.withdrawn).map((row) => row.teamId)
        : []
    case 'knockout': {
      const finals = (state.bracket.at(-1) ?? []).filter((tie) => !tie.third)
      if (finals.length !== 1) return []
      const [final] = finals
      const third = state.bracket.at(-1)?.find((tie) => tie.third)
      return [
        ...known(final?.winner),
        ...known(final?.loser),
        ...known(third?.winner),
        ...known(third?.loser),
      ]
    }
    case 'doubleElimination': {
      const final = state.grandFinal.at(-1)
      return [...known(final?.winner), ...known(final?.loser)]
    }
  }
}

/**
 * The phases of a championship, in the format's order. Stages are not always
 * a chain (two brackets may be fed by the same groups), so who a stage sent on
 * is read from every later stage whose entries name it.
 */
export function phasesOf(view: ChampionshipView, matches: readonly Match[]): Phase[] {
  return view.stages.map((state, index) => {
    const stage = state.stage
    const last = index === view.stages.length - 1
    const games = matches.filter(
      (match) =>
        match.status !== 'discarded' &&
        match.context.kind === 'competition' &&
        match.context.stageId === stage.id,
    )
    const played = games.filter((match) => view.outcomes.get(match.id) !== undefined).length
    const own = new Set(state.entrants ?? [])
    const through: TeamId[] = []
    if (last) {
      through.push(...known(view.champion))
    } else {
      for (const later of view.stages.slice(index + 1)) {
        const fed = later.stage.entries.some(
          (entry) => entry.kind !== 'registered' && entry.stageId === stage.id,
        )
        if (!fed) continue
        for (const teamId of later.entrants ?? []) {
          if (own.has(teamId) && !through.includes(teamId)) through.push(teamId)
        }
      }
    }
    const total = state.entrants === undefined ? 0 : totalOf(state, games)
    /* A stage with no game to play (no teams yet) has nothing due, and is not over for that. */
    const done = state.complete && total > 0
    return {
      stage,
      index,
      shape: stageShape(stage),
      status: state.entrants === undefined ? 'upcoming' : done ? 'done' : 'running',
      played,
      total,
      winners: done ? winnersOf(state) : [],
      through,
      placing: done ? placingOf(state) : [],
      last,
    }
  })
}

/**
 * The phase people are following now: the first still being played, else the
 * last one over, else the first.
 */
export function currentPhase(phases: readonly Phase[]): Phase | undefined {
  return (
    phases.find((phase) => phase.status === 'running') ??
    [...phases].reverse().find((phase) => phase.status === 'done') ??
    phases[0]
  )
}
