import source from '../tokens/tokens.json' with { type: 'json' }

export const themeNames = ['light', 'dark', 'court', 'court-night'] as const
export type ThemeName = (typeof themeNames)[number]

export const semanticNames = [
  'surface',
  'surface-muted',
  'text',
  'text-muted',
  'action',
  'on-action',
] as const
export type SemanticName = (typeof semanticNames)[number]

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
    throw new Error(`Circular token reference: ${[...seen, path].join(' → ')}`)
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

/** The CSS file content generated from the token source. */
export function renderCss(): string {
  const blocks = themeNames.map((theme) => {
    const selector = theme === 'light' ? `:root,\n[data-theme='light']` : `[data-theme='${theme}']`
    const resolved = resolveTheme(theme)
    const lines = semanticNames.map((name) => `  --token-${name}: ${resolved[name]};`)
    return `${selector} {\n${lines.join('\n')}\n}`
  })
  return `/* GENERATED from tokens/tokens.json by \`pnpm --filter @repo/design-tokens generate\`. Do not edit. */\n\n${blocks.join('\n\n')}\n`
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
