import { describe, expect, it } from 'vitest'
import {
  Centavos,
  EntryCentavos,
  centavos,
  maxEntryCentavos,
  parseCentavos,
  splitEvenly,
} from '../src/index'

/*
 * Money is integer centavos (architecture.md section 5): never a float, and
 * a division always adds back up to what was divided.
 */

describe('centavos', () => {
  it('refuses anything that is not a whole number of centavos', () => {
    expect(() => centavos(10.5)).toThrow()
    expect(() => centavos(Number.NaN)).toThrow()
    expect(centavos(0)).toBe(0)
  })
})

describe('splitEvenly', () => {
  it('splits exactly when divisible', () => {
    expect(splitEvenly(centavos(30000), 10)).toEqual(Array<number>(10).fill(3000))
  })

  it('gives the leftover centavos one at a time, larger shares first', () => {
    expect(splitEvenly(centavos(10000), 3)).toEqual([3334, 3333, 3333])
  })

  it('always sums back to the total, shares at most a centavo apart', () => {
    for (let total = 0; total < 500; total += 7) {
      for (let parts = 1; parts <= 14; parts++) {
        const shares = splitEvenly(centavos(total), parts)
        expect(shares.reduce((a, b) => a + b, 0)).toBe(total)
        expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(1)
      }
    }
  })

  it('refuses no parts, part of a part and a negative total', () => {
    expect(() => splitEvenly(centavos(100), 0)).toThrow(RangeError)
    expect(() => splitEvenly(centavos(100), 1.5)).toThrow(RangeError)
    expect(() => splitEvenly(centavos(-1), 2)).toThrow(RangeError)
  })
})

describe('parseCentavos', () => {
  it('reads reais as people type them, without floating point', () => {
    expect(parseCentavos('30')).toBe(3000)
    expect(parseCentavos('R$ 1.234,56')).toBe(123456)
    expect(parseCentavos('12,5')).toBe(1250)
    expect(parseCentavos('12.5')).toBe(1250)
    expect(parseCentavos('1.200')).toBe(120000)
    expect(parseCentavos('0,1')).toBe(10)
    /* 19.99 * 100 is 1998.9999999999998 in floating point. */
    expect(parseCentavos('19,99')).toBe(1999)
    expect(parseCentavos('0,29')).toBe(29)
  })

  it('refuses what is not an amount', () => {
    for (const text of ['', 'abc', '1,234', '-5', '1,2,3', '12.345,6x']) {
      expect(parseCentavos(text)).toBeUndefined()
    }
  })

  it('reads up to R$ 100.000,00, the most one entry may be, and nothing above', () => {
    expect(parseCentavos('100.000,00')).toBe(maxEntryCentavos)
    expect(parseCentavos('100.000,01')).toBeUndefined()
    expect(parseCentavos('99999999999999999999')).toBeUndefined()
  })
})

describe('the cap on one entry', () => {
  it('holds what a command sends, never what is stored', () => {
    expect(EntryCentavos.safeParse(maxEntryCentavos).success).toBe(true)
    expect(EntryCentavos.safeParse(maxEntryCentavos + 1).success).toBe(false)
    /* A row written before the cap still reads. */
    expect(Centavos.safeParse(maxEntryCentavos + 1).success).toBe(true)
  })
})
