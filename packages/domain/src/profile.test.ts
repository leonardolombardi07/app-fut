import { describe, expect, it } from 'vitest'
import { Player, Playstyles, otherPositionsOf, playstyleLimit, playstylesFor } from './index'

describe('player facts', () => {
  it('never lists the main position as another one, nor one twice', () => {
    expect(
      otherPositionsOf({
        position: 'midfielder',
        otherPositions: ['forward', 'midfielder', 'defender', 'forward'],
      }),
    ).toEqual(['defender', 'forward'])
    expect(otherPositionsOf({ position: 'forward' })).toEqual([])
  })

  it('refuses measurements and weak foot out of range', () => {
    const base = {
      id: 'p',
      name: 'P',
      position: 'forward',
      account: { kind: 'guest' },
      ageBand: 'adult',
    }
    expect(
      Player.safeParse({ ...base, heightCm: 176, weightKg: 77, weakFoot: 4, foot: 'right' })
        .success,
    ).toBe(true)
    expect(Player.safeParse({ ...base, heightCm: 40 }).success).toBe(false)
    expect(Player.safeParse({ ...base, weakFoot: 6 }).success).toBe(false)
  })
})

describe('playstyles', () => {
  it('holds a few, each once', () => {
    expect(Playstyles.safeParse(['maestro', 'engine']).success).toBe(true)
    expect(Playstyles.safeParse(['maestro', 'maestro']).success).toBe(false)
    const atLimit = ['maestro', 'engine', 'wall', 'rocket', 'finisher'].slice(0, playstyleLimit)
    expect(Playstyles.safeParse(atLimit).success).toBe(true)
    expect(Playstyles.safeParse([...atLimit, 'aerial']).success).toBe(false)
  })

  it('offers the usual ones for a position first, and all of them', () => {
    const keeper = playstylesFor('goalkeeper')
    expect(keeper.slice(0, 2)).toEqual(['shotStopper', 'sweeperKeeper'])
    expect(new Set(keeper).size).toBe(Playstyles.element.options.length)
  })
})
