import js from '@eslint/js'
import formatjs from 'eslint-plugin-formatjs'
import tseslint from 'typescript-eslint'

// In flat config, a later block that sets the same rule REPLACES the earlier
// options for the files it matches. Each file set therefore gets exactly one
// entry per rule, built from the lists below.

/** No package may import from an app. */
const appImports = { group: ['**/apps/**', '@repo/web'], message: 'Packages never import an app.' }

/** @repo/domain is pure (docs/architecture.md section 3). */
const impureForDomain = {
  group: [
    'react', 'react-dom', 'react-intl', 'hono', 'drizzle-orm', 'msw',
    '@tanstack/*', 'node:*', 'fs', 'path', 'http', 'https', 'crypto',
  ],
  message: '@repo/domain is pure: no framework, database, network or Node imports.',
}

/** UI code uses semantic design tokens only (docs/architecture.md section 12). */
const rawColour = String.raw`#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?|oklch|oklab)\(`
const arbitraryValue = String.raw`[a-z]-\[[^\]]+\]`
const paletteClass = String.raw`\b(bg|text|border|outline|ring|fill|stroke|from|via|to|decoration|divide|accent|caret|shadow|placeholder)-(black|white|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)(-[0-9]{2,3})?\b`
const tokenBans = [
  {
    selector: `Literal[value=/${paletteClass}/]`,
    message: 'Tailwind palette colour. Use a semantic token class such as bg-surface.',
  },
  {
    selector: `TemplateElement[value.raw=/${paletteClass}/]`,
    message: 'Tailwind palette colour. Use a semantic token class such as bg-surface.',
  },
  {
    selector: `Literal[value=/${rawColour}/]`,
    message: 'Raw colour. Use a semantic token class such as bg-surface or text-text-muted.',
  },
  {
    selector: `TemplateElement[value.raw=/${rawColour}/]`,
    message: 'Raw colour. Use a semantic token class such as bg-surface or text-text-muted.',
  },
  {
    selector: `Literal[value=/${arbitraryValue}/]`,
    message: 'Arbitrary Tailwind value. Use the spacing, size and colour scales.',
  },
  {
    selector: `TemplateElement[value.raw=/${arbitraryValue}/]`,
    message: 'Arbitrary Tailwind value. Use the spacing, size and colour scales.',
  },
  {
    selector: "JSXAttribute[name.name='style']",
    message: 'Inline style. Use token-based classes.',
  },
]

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**', '**/.turbo/**', '**/.output/**', '**/.nitro/**',
      '**/.tanstack/**', '**/.vercel/**', '**/dist/**', '**/routeTree.gen.ts',
      '**/playwright-report/**', '**/test-results/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    files: ['packages/**/*.{ts,tsx}'],
    ignores: ['packages/domain/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [appImports] }],
    },
  },
  {
    files: ['packages/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [appImports, impureForDomain] }],
    },
  },
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', ...tokenBans],
    },
  },
  {
    // User-facing text comes from @repo/i18n. The dev-only catalog is exempt, by path.
    files: ['apps/web/src/**/*.tsx'],
    ignores: ['apps/web/src/catalog/**', 'apps/web/src/routes/catalog.tsx'],
    plugins: { formatjs },
    rules: {
      'formatjs/no-literal-string-in-jsx': 'error',
    },
  },
)
