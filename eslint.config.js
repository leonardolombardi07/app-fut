import { join } from 'node:path'
import js from '@eslint/js'
import { includeIgnoreFile } from 'eslint/config'
import formatjs from 'eslint-plugin-formatjs'
import tseslint from 'typescript-eslint'
import { deprecatedPlugin } from './scripts/eslint-deprecated.mjs'

/*
 * A later block that sets the same rule REPLACES the earlier options for the
 * files it matches, so each file set gets exactly one entry per rule.
 */

const appImports = { group: ['**/apps/**', '@repo/web'], message: 'Packages never import an app.' }

/** @repo/domain is pure (architecture.md 3 "Repository"). */
const impureForDomain = {
  group: [
    'react',
    'react-dom',
    'react-intl',
    'hono',
    'drizzle-orm',
    'msw',
    '@tanstack/*',
    'node:*',
    'fs',
    'path',
    'http',
    'https',
    'crypto',
  ],
  message: '@repo/domain is pure: no framework, database, network or Node imports.',
}

/** @repo/rules runs in the API and in the prototype's mock in the browser (C22.8): pure like the domain. */
const impureForRules = {
  group: impureForDomain.group,
  message:
    '@repo/rules runs in the API and the browser: no framework, database, network or Node imports.',
}

/** The mock runs the rules; the rules never run the mock (one arrow, no cycle). */
const mockForRules = {
  group: ['@repo/mocks', '@repo/mocks/**', '**/packages/mocks/**'],
  message: '@repo/rules never imports @repo/mocks: the mock imports the rules.',
}

/** The web app is a frontend: the server is `apps/api`, reached over HTTP (`@/lib/api-link`). */
const serverForWeb = {
  group: [
    '@repo/api',
    '@repo/api/**',
    '**/apps/api/**',
    '**/api/src/**',
    'hono',
    'hono/**',
    '@hono/**',
    'better-auth',
    'better-auth/**',
    '@better-auth/**',
    'drizzle-orm',
    'drizzle-orm/**',
    'postgres',
    '@electric-sql/pglite',
    '@modelcontextprotocol/**',
  ],
  message: 'The web app is a frontend: server code lives in apps/api and is reached over HTTP.',
}

/** The API is an app of its own: it imports packages, never the web app. */
const webForApi = {
  group: ['@repo/web', '**/apps/web/**', '**/web/src/**', '@/**'],
  message: 'apps/api imports nothing from apps/web: share through a package.',
}

/** The rows the device holds: a screen reads them through the hooks, never the collections. */
const collectionInternals = {
  group: ['@/lib/data/subjects/collections', '**/lib/data/subjects/collections'],
  message: 'Read with the hooks and write with the commands exported from @/lib/data.',
}

const defaultExport = {
  selector: 'ExportDefaultDeclaration',
  message: 'Named exports only (AGENTS.md).',
}

/** UI code uses semantic design tokens only (architecture.md 12 "Quality gate"). */
const rawColour = String.raw`#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?|oklch|oklab)\(`
const arbitraryValue = String.raw`[a-z]-\[[^\]]+\]`
const paletteClass = String.raw`\b(bg|text|border|outline|ring|fill|stroke|from|via|to|decoration|divide|accent|caret|shadow|placeholder)-(black|white|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)(-[0-9]{2,3})?\b`
/** Drawn by Satori on the web app's server (`lib/link-preview/share-image.tsx`). */
const shareImage = 'apps/web/src/lib/link-preview/share-image.tsx'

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

const configFiles = ['**/*.config.{ts,js}', '**/scripts/**']

export default tseslint.config(
  // What git ignores (scratch data in `.data/`, build output, env files) is never linted.
  includeIgnoreFile(join(import.meta.dirname, '.gitignore'), 'gitignored'),
  {
    ignores: [
      '**/node_modules/**',
      // Session worktrees are whole copies of the repo: linting them multiplies the run.
      '.claude/**',
      '**/.turbo/**',
      '**/.output/**',
      '**/.nitro/**',
      '**/.tanstack/**',
      '**/.vercel/**',
      '**/dist/**',
      // The browser build's source maps and copies of its scripts (apps/web/vite/source-maps.ts).
      '**/.source-maps/**',
      '**/routeTree.gen.ts',
      // Parked tests (AGENTS.md): not linted or type-checked. The money and trust
      // suite, `money-trust/*.spec.ts` in domain and mocks, is linted like code.
      '**/*.test.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      'func-style': ['error', 'declaration'],
      'no-implicit-coercion': 'error',
      eqeqeq: 'error',
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
    },
  },
  {
    /*
     * The deprecated mark (scripts/eslint-deprecated.mjs): kept for older
     * builds, named with the day it goes.
     */
    files: ['**/*.{ts,tsx}'],
    plugins: { deprecated: deprecatedPlugin },
    rules: {
      'deprecated/mark': 'error',
      'deprecated/overdue': 'warn',
    },
  },
  {
    /* The server accepts what older builds send until the mark's day; the web app never uses it. */
    files: ['packages/**/*.{ts,tsx}', 'apps/api/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-deprecated': 'off',
    },
  },
  { files: ['**/*.js', '**/*.mjs'], ...tseslint.configs.disableTypeChecked },
  {
    // Plain Node scripts, run as they are.
    files: ['**/scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        AbortSignal: 'readonly',
      },
    },
  },
  {
    files: ['packages/**/*.{ts,tsx}'],
    ignores: configFiles,
    rules: {
      'no-restricted-syntax': ['error', defaultExport],
    },
  },
  {
    files: ['packages/**/*.{ts,tsx}'],
    ignores: ['packages/domain/**', 'packages/rules/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [appImports] }],
    },
  },
  {
    files: ['packages/rules/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [appImports, impureForRules, mockForRules] }],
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
    ignores: [shareImage],
    rules: {
      'no-restricted-syntax': ['error', defaultExport, ...tokenBans],
    },
  },
  {
    /*
     * The share image is drawn by Satori, which takes inline styles and
     * colour values (read from the tokens), not classes: it is a picture, not a screen.
     */
    files: [shareImage],
    rules: {
      'no-restricted-syntax': ['error', defaultExport],
    },
  },
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    ignores: ['apps/web/src/lib/data/**', 'apps/web/src/routes/dev/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [collectionInternals, serverForWeb] }],
    },
  },
  {
    /* The data layer, and the /dev proofs that show what the device holds. */
    files: ['apps/web/src/lib/data/**/*.{ts,tsx}', 'apps/web/src/routes/dev/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [serverForWeb] }],
    },
  },
  {
    files: ['apps/api/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [webForApi] }],
    },
  },
  {
    // Vercel's Node launcher calls the module's default export.
    files: ['apps/api/**/*.{ts,tsx}'],
    ignores: ['apps/api/src/vercel.ts', ...configFiles],
    rules: {
      'no-restricted-syntax': ['error', defaultExport],
    },
  },
  {
    // TanStack Router control flow throws `notFound()` and `redirect()` objects.
    files: ['apps/web/src/routes/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/only-throw-error': 'off',
    },
  },
  {
    // User-facing text comes from @repo/i18n. Dev-only routes are exempt, by path.
    files: ['apps/web/src/**/*.tsx'],
    ignores: ['apps/web/src/routes/catalog/**', 'apps/web/src/routes/dev/**'],
    plugins: { formatjs },
    rules: {
      'formatjs/no-literal-string-in-jsx': [
        'error',
        {
          // Our own components take user-facing text through these props.
          props: {
            include: [
              ['*', 'label'],
              ['*', 'title'],
              ['*', 'description'],
              ['*', 'hint'],
              ['*', 'error'],
              ['*', 'kicker'],
              ['*', 'valueText'],
            ],
          },
        },
      ],
    },
  },
)
