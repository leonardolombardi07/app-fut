import { describe, expect, it } from 'vitest'
import { PlayerId, mostSimilar, similarityOf, skillScore, type Attributes } from './index'

function simple(value: number) {
  return { kind: 'simple' as const, value: skillScore(value) }
}

const leo: Attributes = {
  pace: simple(80),
  shooting: simple(70),
  passing: simple(90),
  dribbling: simple(85),
  defending: simple(50),
  physical: simple(60),
}

describe('similarity', () => {
  it('is 100 for the same profile and drops with the gap', () => {
    expect(similarityOf(leo, leo, 'midfielder')).toEqual({ percent: 100, groups: 6 })
    const lower: Attributes = {
      pace: simple(70),
      shooting: simple(60),
      passing: simple(80),
      dribbling: simple(75),
      defending: simple(40),
      physical: simple(50),
    }
    expect(similarityOf(leo, lower, 'midfielder')).toEqual({ percent: 90, groups: 6 })
  })

  it('compares only what both rated, and needs half of the groups', () => {
    const three: Attributes = { pace: simple(80), shooting: simple(70), passing: simple(90) }
    expect(similarityOf(leo, three, 'midfielder')).toEqual({ percent: 100, groups: 3 })
    const two: Attributes = { pace: simple(80), shooting: simple(70) }
    expect(similarityOf(leo, two, 'midfielder')).toBeNull()
  })

  it('weighs details inside a detailed group', () => {
    const detailed: Attributes = {
      ...leo,
      pace: {
        kind: 'detailed',
        values: { acceleration: skillScore(80), sprintSpeed: skillScore(60) },
      },
    }
    /* Sprint speed is 55% of pace: a 20 point gap there is 11 on pace, 11 / 6 groups. */
    expect(similarityOf(leo, detailed, 'midfielder')?.percent).toBe(98)
  })

  it('compares a goalkeeper on goalkeeping only', () => {
    const keeper: Attributes = { goalkeeping: simple(80), pace: simple(10) }
    const other: Attributes = { goalkeeping: simple(70) }
    expect(similarityOf(keeper, other, 'goalkeeper')).toEqual({ percent: 90, groups: 1 })
    expect(similarityOf(keeper, leo, 'goalkeeper')).toBeNull()
  })

  it('orders the most alike first and leaves the player out', () => {
    const me = { playerId: PlayerId.parse('player-me'), attributes: leo }
    const near = {
      playerId: PlayerId.parse('player-near'),
      attributes: { ...leo, pace: simple(70) },
    }
    const far = { playerId: PlayerId.parse('player-far'), attributes: { ...leo, pace: simple(20) } }
    const twin = { playerId: PlayerId.parse('player-twin'), attributes: leo }
    const result = mostSimilar(me, 'midfielder', [far, me, near, twin])
    expect(result.map((entry) => entry.playerId)).toEqual([
      'player-twin',
      'player-near',
      'player-far',
    ])
  })
})
