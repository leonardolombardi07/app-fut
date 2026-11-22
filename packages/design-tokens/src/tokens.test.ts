import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  contrastRatio,
  kitNames,
  renderCss,
  resolveFixed,
  resolveTheme,
  themeNames,
  type FixedName,
  type SemanticName,
  type ThemeName,
} from './index'

// Every foreground/background pair a screen may combine.
const pairs: [SemanticName, SemanticName][] = [
  ['text', 'surface'],
  ['text', 'surface-muted'],
  ['text-muted', 'surface'],
  ['text-muted', 'surface-muted'],
  ['on-action', 'action'],
  ['positive', 'surface'],
  ['positive', 'surface-muted'],
  ['warning', 'surface'],
  ['warning', 'surface-muted'],
  ['danger', 'surface'],
  ['danger', 'surface-muted'],
]

// Pairs that never change with the theme: the celebration register and team kits.
const fixedPairs: [FixedName, FixedName][] = [
  ['on-stage', 'stage'],
  ['on-stage', 'stage-raised'],
  ['on-stage-muted', 'stage'],
  ['on-stage-muted', 'stage-raised'],
  ['volt', 'stage'],
  ['on-volt', 'volt'],
  ...kitNames.map((kit): [FixedName, FixedName] => [`on-kit-${kit}`, `kit-${kit}`]),
]

// WCAG AA (4.5:1) everywhere, AAA (7:1) on the court themes.
const minimum: Record<ThemeName, number> = {
  light: 4.5,
  dark: 4.5,
  court: 7,
  'court-night': 7,
}

describe('contrast', () => {
  for (const theme of themeNames) {
    const resolved = resolveTheme(theme)
    for (const [fg, bg] of pairs) {
      it(`${theme}: ${fg} on ${bg} is at least ${minimum[theme]}:1`, () => {
        expect(contrastRatio(resolved[fg], resolved[bg])).toBeGreaterThanOrEqual(minimum[theme])
      })
    }
  }

  const fixed = resolveFixed()
  for (const [fg, bg] of fixedPairs) {
    it(`fixed: ${fg} on ${bg} is at least 4.5:1`, () => {
      expect(contrastRatio(fixed[fg], fixed[bg])).toBeGreaterThanOrEqual(4.5)
    })
  }

  it('computes known ratios', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrastRatio('#ffffff', '#ffffff')).toBe(1)
  })
})

describe('generated CSS', () => {
  it('is up to date with tokens.json (run `generate` if this fails)', () => {
    const onDisk = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8')
    expect(onDisk.replaceAll('\r\n', '\n')).toBe(renderCss())
  })
})
