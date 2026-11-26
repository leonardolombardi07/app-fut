import { describe, expect, it } from 'vitest'
import {
  Formation,
  TeamSize,
  defaultFormation,
  formationText,
  formationsFor,
  outfieldCount,
  rolesOf,
  usualFormations,
} from './lineup'

const sizes = Array.from({ length: 10 }, (_, index) => TeamSize.parse(index + 2))

describe('formations', () => {
  it('offers every drawable formation, the usual ones first and each once', () => {
    for (const size of sizes) {
      const all = formationsFor(size)
      const texts = all.map(formationText)
      expect(new Set(texts).size).toBe(texts.length)
      expect(all.slice(0, usualFormations(size).length)).toEqual(usualFormations(size))
      expect(all[0]).toEqual(defaultFormation(size))
      for (const formation of all) {
        expect(Formation.safeParse(formation).success).toBe(true)
        expect(outfieldCount(formation)).toBe(size - 1)
        expect(rolesOf(formation)).toHaveLength(size)
      }
    }
  })

  it('knows the common and the unusual shapes of an eleven', () => {
    const texts = formationsFor(TeamSize.parse(11)).map(formationText)
    for (const known of ['4-4-2', '4-3-3', '3-5-2', '4-2-3-1', '4-1-2-1-2', '5-3-2', '3-4-3']) {
      expect(texts).toContain(known)
    }
    expect(texts.length).toBeGreaterThan(200)
  })

  it('names the lines of a five-line shape from the holding midfield up', () => {
    expect(rolesOf([4, 1, 2, 1, 2])).toEqual([
      'GK',
      'LB',
      'CB',
      'CB',
      'RB',
      'DM',
      'CM',
      'CM',
      'AM',
      'ST',
      'ST',
    ])
  })
})
