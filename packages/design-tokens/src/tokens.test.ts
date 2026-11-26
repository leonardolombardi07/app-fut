import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  contrastRatio,
  kitColour,
  kitNames,
  readableOn,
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
  ['text', 'drop'],
]

/*
 * Graphics, not text: the podium's trophies. WCAG asks 3:1 of a graphic; the
 * court themes, made for sunlight and floodlights, ask AA of them too.
 */
const graphicPairs: [SemanticName, SemanticName][] = (
  ['medal-gold', 'medal-silver', 'medal-bronze'] as const
).flatMap((medal): [SemanticName, SemanticName][] => [
  [medal, 'surface'],
  [medal, 'surface-muted'],
])
const graphicMinimum: Record<ThemeName, number> = {
  light: 3,
  dark: 3,
  court: 4.5,
  'court-night': 4.5,
}

// Pairs that never change with the theme: the celebration register and team kits.
const fixedPairs: [FixedName, FixedName][] = [
  ['on-stage', 'stage'],
  ['on-stage', 'stage-raised'],
  ['on-stage-muted', 'stage'],
  ['on-stage-muted', 'stage-raised'],
  ['volt', 'stage'],
  ['on-volt', 'volt'],
  ['on-pitch', 'pitch'],
  ['on-pitch', 'pitch-stripe'],
  ['on-position', 'position'],
  ['on-rating', 'rating-from'],
  ['on-rating', 'rating-to'],
  ['on-award', 'award-edge'],
  ['on-award', 'award-shine'],
  ['on-band', 'band-high'],
  ['on-band', 'band-middle'],
  ['on-band', 'band-low'],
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
    for (const [fg, bg] of graphicPairs) {
      it(`${theme}: ${fg} on ${bg} is at least ${String(graphicMinimum[theme])}:1`, () => {
        expect(contrastRatio(resolved[fg], resolved[bg])).toBeGreaterThanOrEqual(
          graphicMinimum[theme],
        )
      })
    }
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

describe('picked colours', () => {
  it('reads black on light colours and white on dark ones, never below AA', () => {
    expect(readableOn('#ffffff')).toBe('#000000')
    expect(readableOn('#000000')).toBe('#ffffff')
    expect(readableOn('#ffd60a')).toBe('#000000')
    expect(readableOn('#1f57e0')).toBe('#ffffff')
    for (let value = 0; value < 0xffffff; value += 0x0f0f0f) {
      const hex = `#${value.toString(16).padStart(6, '0')}`
      expect(contrastRatio(hex, readableOn(hex))).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('knows every kit as a hex colour', () => {
    for (const kit of kitNames) expect(kitColour(kit)).toMatch(/^#[0-9a-f]{6}$/i)
  })
})
