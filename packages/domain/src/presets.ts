import {
  defaultTiebreakers,
  type DoubleEliminationStage,
  type Entry,
  type KnockoutStage,
  type LeagueStage,
  type GroupsStage,
  type Stage,
  type SwissStage,
  type TieRule,
} from './competition'
import { StageId } from './ids'

/*
 * Formats an organizer picks from. A preset is only a recipe of stages with
 * defaults for a number of teams: once created, a championship is its stages,
 * and nothing reads the preset again. Each preset here finishes every
 * simulated tournament across the team counts it accepts (presets.test.ts).
 */

export const presetIds = [
  'league',
  'doubleLeague',
  'knockout',
  'twoLegKnockout',
  'worldCup',
  'worldCupThirds',
  'champions',
  'libertadores',
  'stateCup',
  'hexagonal',
  'lightning',
  'swiss',
  'doubleElimination',
  'nordeste',
] as const
export type PresetId = (typeof presetIds)[number]

/** The parts of a format, named by the screens in the person's language. */
export type StageRole =
  'league' | 'groups' | 'knockout' | 'playoff' | 'final' | 'swiss' | 'doubleElimination'
export type StageNames = Record<StageRole, string>

/** Why a format does not fit a number of teams. */
export type Misfit =
  | { kind: 'tooFew'; min: number }
  | { kind: 'tooMany'; max: number }
  | { kind: 'even' }
  | { kind: 'groups' }

export type PresetFit =
  { fits: true; stages: Stage[]; estimate: Estimate } | { fits: false; misfit: Misfit }

export type Estimate = {
  /** Games to play, all stages, when nothing is discarded. */
  games: number
  /** Dates (rounds) needed if every team plays once per date. */
  dates: number
  /** Group sizes of the first group stage, if any. */
  groups: number[]
  /** Teams that start without a first-round opponent in the first knockout. */
  byes: number
}

const standard = { points: { win: 3, draw: 1, loss: 0 }, tiebreakers: [...defaultTiebreakers] }
const walkover = { goals: 3 }
const order = { kind: 'order' as const }
const single: TieRule = { legs: 1, level: 'penalties' }
const double: TieRule = { legs: 2, level: 'penalties' }

function id(value: string): StageId {
  return StageId.parse(value)
}

function league(
  names: StageNames,
  extra: Partial<LeagueStage> & { entries?: Entry[] } = {},
): LeagueStage {
  return {
    id: id('liga'),
    name: names.league,
    kind: 'league',
    entries: [{ kind: 'registered' }],
    seeding: order,
    walkover,
    ...standard,
    legs: 1,
    ...extra,
  }
}

function groups(names: StageNames, groupCount: number, legs: 1 | 2): GroupsStage {
  return {
    id: id('grupos'),
    name: names.groups,
    kind: 'groups',
    entries: [{ kind: 'registered' }],
    seeding: order,
    walkover,
    ...standard,
    groupCount,
    legs,
  }
}

function knockout(
  names: StageNames,
  extra: Partial<KnockoutStage> & { entries: Entry[] },
): KnockoutStage {
  return {
    id: id('mata-mata'),
    name: names.knockout,
    kind: 'knockout',
    seeding: order,
    walkover,
    tie: single,
    final: single,
    thirdPlace: false,
    ...extra,
  }
}

function swiss(names: StageNames, rounds: number): SwissStage {
  return {
    id: id('suico'),
    name: names.swiss,
    kind: 'swiss',
    entries: [{ kind: 'registered' }],
    seeding: order,
    walkover,
    points: standard.points,
    /* Buchholz first: in a Swiss table it says who met the stronger teams. */
    tiebreakers: ['opponentsPoints', ...defaultTiebreakers.filter((row) => row !== 'headToHead')],
    rounds,
  }
}

function doubleElimination(names: StageNames): DoubleEliminationStage {
  return {
    id: id('dupla'),
    name: names.doubleElimination,
    kind: 'doubleElimination',
    entries: [{ kind: 'registered' }],
    seeding: order,
    walkover,
    tie: single,
    final: single,
    reset: true,
  }
}

function powerOfTwoAtMost(value: number): number {
  let power = 1
  while (power * 2 <= value) power *= 2
  return power
}

/** A power-of-two number of groups of 3 to 5, as close to 4 as there is. */
function groupCountFor(teams: number, counts: readonly number[]): number | undefined {
  const fitting = counts.filter((count) => teams / count >= 3 && teams / count <= 5)
  return [...fitting].sort((a, b) => Math.abs(teams / a - 4) - Math.abs(teams / b - 4))[0]
}

type Recipe = {
  id: PresetId
  /** Shown first in the gallery. */
  popular: boolean
  min: number
  max: number
  build: (teams: number, names: StageNames) => Stage[] | Misfit
}

const recipes: readonly Recipe[] = [
  {
    id: 'league',
    popular: true,
    min: 3,
    max: 32,
    build: (_teams, names) => [league(names)],
  },
  {
    id: 'doubleLeague',
    popular: true,
    min: 3,
    max: 24,
    build: (_teams, names) => [league(names, { legs: 2 })],
  },
  {
    id: 'knockout',
    popular: true,
    min: 3,
    max: 32,
    build: (_teams, names) => [knockout(names, { entries: [{ kind: 'registered' }] })],
  },
  {
    id: 'twoLegKnockout',
    popular: false,
    min: 4,
    max: 32,
    build: (_teams, names) => [
      knockout(names, { entries: [{ kind: 'registered' }], tie: double, final: double }),
    ],
  },
  {
    id: 'worldCup',
    popular: true,
    min: 6,
    max: 40,
    build: (teams, names) => {
      const count = groupCountFor(teams, [2, 4, 8])
      if (count === undefined) return { kind: 'groups' }
      return [
        groups(names, count, 1),
        knockout(names, {
          entries: [{ kind: 'groupPlaces', stageId: id('grupos'), places: [1, 2] }],
          thirdPlace: true,
        }),
      ]
    },
  },
  {
    id: 'worldCupThirds',
    popular: false,
    min: 9,
    max: 30,
    build: (teams, names) => {
      const count = groupCountFor(teams, [3, 6])
      if (count === undefined) return { kind: 'groups' }
      const size = powerOfTwoAtMost(3 * count)
      return [
        groups(names, count, 1),
        knockout(names, {
          entries: [
            { kind: 'groupPlaces', stageId: id('grupos'), places: [1, 2] },
            { kind: 'bestOfPlace', stageId: id('grupos'), place: 3, count: size - 2 * count },
          ],
        }),
      ]
    },
  },
  {
    id: 'champions',
    popular: true,
    min: 8,
    max: 32,
    build: (teams, names) => {
      if (teams % 2 === 1) return { kind: 'even' }
      /* As the 2024 Champions League: half of the knockout goes straight in, the next places play for the rest. */
      const size = powerOfTwoAtMost(Math.floor((teams * 2) / 3))
      const direct = size / 2
      return [
        league(names, { gamesEach: Math.min(teams - 1, Math.max(4, Math.floor(teams / 2)), 8) }),
        knockout(names, {
          id: id('playoff'),
          name: names.playoff,
          entries: [{ kind: 'table', stageId: id('liga'), from: direct + 1, to: direct + size }],
          tie: double,
          final: double,
          rounds: 1,
        }),
        knockout(names, {
          id: id('mata-mata'),
          name: names.knockout,
          entries: [
            { kind: 'table', stageId: id('liga'), from: 1, to: direct },
            { kind: 'winners', stageId: id('playoff') },
          ],
          tie: double,
          final: single,
        }),
      ]
    },
  },
  {
    id: 'libertadores',
    popular: false,
    min: 6,
    max: 40,
    build: (teams, names) => {
      const count = groupCountFor(teams, [2, 4, 8])
      if (count === undefined) return { kind: 'groups' }
      return [
        groups(names, count, 2),
        knockout(names, {
          entries: [{ kind: 'groupPlaces', stageId: id('grupos'), places: [1, 2] }],
          tie: double,
          final: single,
        }),
      ]
    },
  },
  {
    id: 'stateCup',
    popular: true,
    min: 5,
    max: 24,
    build: (teams, names) => {
      const size = teams >= 12 ? 8 : 4
      return [
        league(names),
        knockout(names, {
          entries: [{ kind: 'table', stageId: id('liga'), from: 1, to: size }],
          tie: { legs: 1, level: 'betterPlaced' },
          final: double,
        }),
      ]
    },
  },
  {
    id: 'hexagonal',
    popular: false,
    min: 8,
    max: 24,
    build: (_teams, names) => [
      league(names),
      league(names, {
        id: id('final'),
        name: names.final,
        entries: [{ kind: 'table', stageId: id('liga'), from: 1, to: 6 }],
      }),
    ],
  },
  {
    id: 'lightning',
    popular: true,
    min: 6,
    max: 16,
    build: (teams, names) => {
      const count = teams <= 9 ? 2 : 4
      return [
        groups(names, count, 1),
        knockout(names, {
          entries: [
            { kind: 'groupPlaces', stageId: id('grupos'), places: count === 2 ? [1, 2] : [1] },
          ],
        }),
      ]
    },
  },
  {
    id: 'swiss',
    popular: false,
    min: 6,
    max: 32,
    build: (teams, names) => [swiss(names, Math.min(teams - 1, Math.ceil(Math.log2(teams)) + 1))],
  },
  {
    id: 'doubleElimination',
    popular: false,
    min: 3,
    max: 32,
    build: (_teams, names) => [doubleElimination(names)],
  },
  {
    id: 'nordeste',
    popular: false,
    min: 8,
    max: 24,
    build: (_teams, names) => [
      { ...groups(names, 2, 1), opponents: 'paired' },
      knockout(names, {
        entries: [{ kind: 'groupPlaces', stageId: id('grupos'), places: [1, 2, 3, 4] }],
      }),
    ],
  },
]

export function presetRecipe(preset: PresetId): Recipe {
  const recipe = recipes.find((row) => row.id === preset)
  if (!recipe) throw new Error(`Unknown preset ${preset}`)
  return recipe
}

/** Every preset, the popular ones first. */
export const presetsInOrder: readonly PresetId[] = [
  ...recipes.filter((recipe) => recipe.popular),
  ...recipes.filter((recipe) => !recipe.popular),
].map((recipe) => recipe.id)

/** A preset's stages for this many teams, with what to expect, or why it does not fit. */
export function presetFor(preset: PresetId, teams: number, names: StageNames): PresetFit {
  const recipe = presetRecipe(preset)
  if (teams < recipe.min) return { fits: false, misfit: { kind: 'tooFew', min: recipe.min } }
  if (teams > recipe.max) return { fits: false, misfit: { kind: 'tooMany', max: recipe.max } }
  const built = recipe.build(teams, names)
  if (!Array.isArray(built)) return { fits: false, misfit: built }
  return { fits: true, stages: built, estimate: estimate(built, teams) }
}

/** Dates of one round-robin: an odd group rests a team each round. */
function roundsOf(size: number): number {
  return size % 2 === 0 ? size - 1 : size
}

function sizesOf(teams: number, groupCount: number): number[] {
  return Array.from(
    { length: groupCount },
    (_, index) => Math.floor(teams / groupCount) + (index < teams % groupCount ? 1 : 0),
  )
}

/** Games, dates and shape of a list of stages for this many teams, before any is played. */
export function estimate(stages: readonly Stage[], teams: number): Estimate {
  const counts = new Map<string, { teams: number; groups: number; winners: number }>()
  const result: Estimate = { games: 0, dates: 0, groups: [], byes: 0 }
  for (const stage of stages) {
    let entering = 0
    for (const entry of stage.entries) {
      const source = entry.kind === 'registered' ? undefined : counts.get(entry.stageId)
      if (entry.kind === 'registered') entering += teams
      else if (entry.kind === 'table')
        entering += Math.min(entry.to, source?.teams ?? 0) - entry.from + 1
      else if (entry.kind === 'groupPlaces') entering += entry.places.length * (source?.groups ?? 0)
      else if (entry.kind === 'bestOfPlace') entering += entry.count
      else entering += source?.winners ?? 0
    }
    entering = Math.max(0, entering)
    if (stage.kind === 'swiss') {
      const rounds = Math.min(stage.rounds, entering % 2 === 0 ? entering - 1 : entering)
      result.games += Math.floor(entering / 2) * rounds
      result.dates += rounds
      counts.set(stage.id, { teams: entering, groups: 0, winners: 0 })
      continue
    }
    if (stage.kind === 'doubleElimination') {
      let size = 2
      while (size < entering) size *= 2
      const levels = Math.log2(size)
      if (result.byes === 0) result.byes = size - entering
      /* Every loser loses twice and the runner-up wins the lower bracket: the grand final, once if no reset. */
      result.games += (2 * entering - 3) * stage.tie.legs + stage.final.legs
      result.dates += levels + 2 * (levels - 1) + 1
      counts.set(stage.id, { teams: entering, groups: 0, winners: 1 })
      continue
    }
    if (stage.kind === 'knockout') {
      let size = 2
      while (size < entering) size *= 2
      const total = Math.log2(size)
      const playing = Math.min(stage.rounds ?? total, total)
      if (result.byes === 0) result.byes = size - entering
      for (let round = 1; round <= playing; round++) {
        const rule = round === total ? stage.final : stage.tie
        const ties = round === 1 ? entering - size / 2 : size / 2 ** round
        const third = round === total && stage.thirdPlace && total >= 2 ? 1 : 0
        result.games += (ties + third) * rule.legs
        result.dates += rule.legs
      }
      counts.set(stage.id, { teams: entering, groups: 0, winners: size / 2 ** playing })
      continue
    }
    const sizes = stage.kind === 'groups' ? sizesOf(entering, stage.groupCount) : [entering]
    if (stage.kind === 'groups' && result.groups.length === 0) result.groups = sizes
    if (stage.kind === 'groups' && stage.opponents === 'paired') {
      for (let pair = 0; pair * 2 + 1 < sizes.length; pair++) {
        const a = sizes[pair * 2] ?? 0
        const b = sizes[pair * 2 + 1] ?? 0
        result.games += a * b * stage.legs
      }
      result.dates += stage.legs * Math.max(...sizes)
    } else if (stage.kind === 'league' && stage.gamesEach !== undefined) {
      result.games += Math.floor((entering * stage.gamesEach) / 2)
      result.dates += stage.gamesEach
    } else {
      result.games += sizes.reduce((sum, size) => sum + (stage.legs * size * (size - 1)) / 2, 0)
      result.dates += stage.legs * Math.max(...sizes.map(roundsOf))
    }
    counts.set(stage.id, { teams: entering, groups: sizes.length, winners: 0 })
  }
  return result
}
