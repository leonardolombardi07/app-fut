import { describe, expect, it } from 'vitest'
import { centavos, splitEvenly } from './money'

describe('centavos', () => {
  it('rejects fractional values', () => {
    expect(() => centavos(10.5)).toThrow()
  })
})

describe('splitEvenly', () => {
  it('splits exactly when divisible', () => {
    expect(splitEvenly(centavos(30000), 10)).toEqual(Array(10).fill(3000))
  })

  it('distributes the remainder one centavo at a time, larger shares first', () => {
    expect(splitEvenly(centavos(10000), 3)).toEqual([3334, 3333, 3333])
  })

  it('always sums back to the total', () => {
    for (let total = 0; total < 500; total += 7) {
      for (let parts = 1; parts <= 14; parts++) {
        const shares = splitEvenly(centavos(total), parts)
        expect(shares.reduce((a, b) => a + b, 0)).toBe(total)
        expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(1)
      }
    }
  })

  it('rejects invalid input', () => {
    expect(() => splitEvenly(centavos(100), 0)).toThrow(RangeError)
    expect(() => splitEvenly(centavos(100), 1.5)).toThrow(RangeError)
    expect(() => splitEvenly(centavos(-1), 2)).toThrow(RangeError)
  })
})
