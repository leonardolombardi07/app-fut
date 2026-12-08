import source from '../tokens/tokens.json' with { type: 'json' }

export { namedColour } from './colour-names'

export const themeNames = ['light', 'dark', 'court', 'court-night'] as const
export type ThemeName = (typeof themeNames)[number]

export const semanticNames = [
  'surface',
  'surface-muted',
  'text',
  'text-muted',
  'border',
  'drop',
  'action',
  'on-action',
  'positive',
  'warning',
  'danger',
  'medal-gold',
  'medal-silver',
  'medal-bronze',
  /* Chart series in a fixed order, chosen to stay apart for colour-blind eyes in each theme. */
  'series-1',
  'series-2',
  'series-3',
  /* A court's format (futsal, society, campo): its icon's colour, in the base register. */
  'format-futsal',
  'format-society',
  'format-campo',
] as const
export type SemanticName = (typeof semanticNames)[number]

export const kitNames = [
  'blue',
  'orange',
  'green',
  'yellow',
  'white',
  'black',
  'red',
  'purple',
] as const
export type KitName = (typeof kitNames)[number]

/** The colours a card can be (a match event's `CardColour`): painted on the card itself. */
export const cardNames = ['yellow', 'red', 'blue', 'green', 'white'] as const
export type CardName = (typeof cardNames)[number]

/** Tokens that do not change with the theme: the pitch, team kits and the celebration register. */
export const fixedNames = [
  'pitch',
  'pitch-stripe',
  'pitch-line',
  'on-pitch',
  'position',
  'on-position',
  'rating-from',
  'rating-to',
  'on-rating',
  'award-edge',
  'award-shine',
  'on-award',
  'stage-medal-gold',
  'stage-medal-silver',
  'stage-medal-bronze',
  'band-high',
  'band-middle',
  'band-low',
  'on-band',
  'flag-sky',
  'stage',
  'stage-raised',
  'stage-line',
  'on-stage',
  'on-stage-muted',
  'volt',
  'on-volt',
  ...kitNames.flatMap((kit) => [`kit-${kit}`, `on-kit-${kit}`] as const),
  ...cardNames.map((card) => `card-${card}` as const),
] as const
export type FixedName = (typeof fixedNames)[number]

export type ResolvedTheme = Record<SemanticName, string>

type TokenNode = { $value?: string; [key: string]: unknown }

function lookup(path: string): TokenNode {
  let node: unknown = source
  for (const key of path.split('.')) {
    if (typeof node !== 'object' || node === null || !(key in node)) {
      throw new Error(`Unknown token: ${path}`)
    }
    node = (node as Record<string, unknown>)[key]
  }
  return node as TokenNode
}

/** Follow `{alias.path}` references until a literal value is reached. */
function resolveValue(path: string, seen: string[] = []): string {
  if (seen.includes(path)) {
    throw new Error(`Circular token reference: ${[...seen, path].join(' -> ')}`)
  }
  const value = lookup(path).$value
  if (typeof value !== 'string') {
    throw new Error(`Token has no $value: ${path}`)
  }
  const alias = /^\{(.+)\}$/.exec(value)
  return alias?.[1] ? resolveValue(alias[1], [...seen, path]) : value
}

export function resolveTheme(theme: ThemeName): ResolvedTheme {
  return Object.fromEntries(
    semanticNames.map((name) => [name, resolveValue(`theme.${theme}.${name}`)]),
  ) as ResolvedTheme
}

export function resolveFixed(): Record<FixedName, string> {
  return Object.fromEntries(
    fixedNames.map((name) => [name, resolveValue(`fixed.${name}`)]),
  ) as Record<FixedName, string>
}

const newline = String.fromCharCode(10)

function block(selector: string, declarations: readonly (readonly [string, string])[]): string {
  const lines = declarations.map(([name, value]) => `  --token-${name}: ${value};`)
  return [`${selector} {`, ...lines, '}'].join(newline)
}

/** The CSS file content generated from the token source. */
export function renderCss(): string {
  const fixed = resolveFixed()
  const header =
    '/* GENERATED from tokens/tokens.json by `pnpm --filter @repo/design-tokens generate`. Do not edit. */'
  const blocks = [
    block(
      ':root',
      fixedNames.map((name) => [name, fixed[name]] as const),
    ),
    ...themeNames.map((theme) => {
      const resolved = resolveTheme(theme)
      const selector =
        theme === 'light'
          ? [':root,', "[data-theme='light']"].join(newline)
          : `[data-theme='${theme}']`
      return block(
        selector,
        semanticNames.map((name) => [name, resolved[name]] as const),
      )
    }),
  ]
  return [header, ...blocks].join(newline + newline) + newline
}

function channel(hex: string, offset: number): number {
  const c = parseInt(hex.slice(offset, offset + 2), 16) / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function luminance(hex: string): number {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) {
    throw new Error(`Contrast needs a 6-digit hex colour, got: ${hex}`)
  }
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5)
}

/** WCAG 2 contrast ratio between two hex colours. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

/**
 * Text that stays readable on a colour someone picked: black or white,
 * whichever contrasts more. Picked colours are not tokens, so this is the
 * only guarantee they get.
 */
export function readableOn(hex: string): '#000000' | '#ffffff' {
  return contrastRatio(hex, '#000000') >= contrastRatio(hex, '#ffffff') ? '#000000' : '#ffffff'
}

/** A fixed palette colour as a hex value. */
export function kitColour(kit: KitName): string {
  return resolveFixed()[`kit-${kit}`]
}

function toLab(hex: string): readonly [number, number, number] {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`Lab needs a 6-digit hex colour, got: ${hex}`)
  const r = channel(hex, 1)
  const g = channel(hex, 3)
  const b = channel(hex, 5)
  /* sRGB to XYZ (D65), then to CIELAB. */
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
  function f(t: number): number {
    return t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116
  }
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
}

/**
 * How different two colours look (CIE76 distance in Lab). Unlike contrast it
 * sees hue too: red and blue of the same lightness are far apart. Under about
 * 25 two shirts are hard to tell apart across a pitch.
 */
export function colourDistance(a: string, b: string): number {
  const [l1, a1, b1] = toLab(a)
  const [l2, a2, b2] = toLab(b)
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2)
}
