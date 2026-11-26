import { describe, expect, it } from 'vitest'
import { type ChampionshipView } from './championship'
import { type Stage } from './competition'
import { StageId } from './ids'
import { presetFor, presetRecipe, presetsInOrder, type PresetId, type StageNames } from './presets'
import { simulateChampionship, trialCompetition } from './simulation'

/*
 * Every preset, run to its end many times: random results in random order,
 * W.O.s, a team withdrawing, a result voided after later games were played,
 * abandoned games replayed or left to stand, draws of lots where nothing else
 * separates teams, and a format change on the way. Whatever happens:
 * generating twice adds nothing, a played game never changes or goes away,
 * and the championship ends with exactly one champion.
 */

export const names: StageNames = {
  league: 'Liga',
  groups: 'Grupos',
  knockout: 'Mata-mata',
  playoff: 'Play-off',
  final: 'Final',
  swiss: 'Suíço',
  doubleElimination: 'Dupla eliminação',
}

function competition(preset: PresetId, teams: number) {
  const fit = presetFor(preset, teams, names)
  if (!fit.fits) throw new Error(`${preset} does not fit ${String(teams)}`)
  return { ...trialCompetition(fit.stages, teams), preset }
}

/**
 * The change an organizer makes halfway: a table that ends the championship
 * gets a final four; a knockout's final is played over two legs.
 */
function halfwayChange(stages: readonly Stage[], view: ChampionshipView): Stage[] | undefined {
  const last = stages.at(-1)
  if (!last || stages.length >= 6) return undefined
  switch (last.kind) {
    case 'league':
    case 'swiss': {
      const teams = view.stages.at(-1)?.entrants?.length ?? 0
      if (teams < 4) return undefined
      return [
        ...stages,
        {
          id: StageId.parse('final-four'),
          name: 'Final four',
          kind: 'knockout',
          entries: [{ kind: 'table', stageId: last.id, from: 1, to: 4 }],
          seeding: { kind: 'order' },
          walkover: { goals: 3 },
          tie: { legs: 1, level: 'penalties' },
          final: { legs: 1, level: 'penalties' },
          thirdPlace: false,
        },
      ]
    }
    case 'knockout':
      return [...stages.slice(0, -1), { ...last, final: { legs: 2, level: 'penalties' } }]
    case 'groups':
    case 'doubleElimination':
      return undefined
  }
}

describe('every preset ends with one champion', () => {
  for (const preset of presetsInOrder) {
    const { min, max } = presetRecipe(preset)
    const counts = [...new Set([min, min + 1, Math.round((min + max) / 2), max])]
    for (const teams of counts) {
      if (!presetFor(preset, teams, names).fits) continue
      it(`${preset} with ${String(teams)} teams`, { timeout: 120_000 }, () => {
        const start = competition(preset, teams)
        for (const seed of [1, 2, 3]) {
          const run = simulateChampionship(start, { seed: seed * 7919 + teams, disrupt: true })
          expect(run.violations, `seed ${String(seed)}`).toEqual([])
          expect(run.view.champion, `seed ${String(seed)}`).toBeDefined()
        }
        /* Changing the format halfway still finishes, and never touches a played game. */
        const changed = simulateChampionship(start, {
          seed: teams * 31,
          disrupt: true,
          change: halfwayChange,
        })
        expect(changed.violations).toEqual([])
        expect(changed.view.champion).toBeDefined()

        /* Without disruptions, exactly the games the estimate promised are played. */
        const calm = simulateChampionship(start, { seed: teams, disrupt: false })
        const fit = presetFor(preset, teams, names)
        expect(calm.view.champion).toBeDefined()
        if (preset === 'doubleElimination') {
          /* The grand final is replayed only when the lower-bracket team wins it. */
          expect(fit.fits && calm.games - fit.estimate.games).toBeGreaterThanOrEqual(0)
          expect(fit.fits && calm.games - fit.estimate.games).toBeLessThanOrEqual(1)
        } else {
          expect(fit.fits && calm.games).toBe(fit.fits && fit.estimate.games)
        }
      })
    }
  }
})

describe('presets fit only where they can run', () => {
  it('says why a format does not fit', () => {
    expect(presetFor('champions', 9, names)).toEqual({ fits: false, misfit: { kind: 'even' } })
    expect(presetFor('worldCup', 4, names)).toEqual({
      fits: false,
      misfit: { kind: 'tooFew', min: 6 },
    })
  })

  it('estimates games and dates from the stages alone', () => {
    const league = presetFor('league', 8, names)
    expect(league.fits && league.estimate).toMatchObject({ games: 28, dates: 7 })
    const double = presetFor('doubleLeague', 6, names)
    expect(double.fits && double.estimate).toMatchObject({ games: 30, dates: 10 })
    const cup = presetFor('knockout', 6, names)
    expect(cup.fits && cup.estimate).toMatchObject({ games: 5, byes: 2 })
    const world = presetFor('worldCup', 16, names)
    expect(world.fits && world.estimate).toMatchObject({ games: 24 + 8, groups: [4, 4, 4, 4] })
    const swiss = presetFor('swiss', 16, names)
    expect(swiss.fits && swiss.estimate).toMatchObject({ games: 8 * 5, dates: 5 })
    const nordeste = presetFor('nordeste', 16, names)
    expect(nordeste.fits && nordeste.estimate).toMatchObject({ games: 64 + 7 })
  })
})
