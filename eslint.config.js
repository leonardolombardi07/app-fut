import js from '@eslint/js'
import tseslint from 'typescript-eslint'

// Imports that would make @repo/domain depend on a framework, a database or the network.
const impureForDomain = [
  'react', 'react-dom', 'react-intl', 'hono', 'drizzle-orm', 'msw',
  '@tanstack/*', 'node:*', 'fs', 'path', 'http', 'https',
]

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**', '**/.turbo/**', '**/.output/**', '**/.nitro/**',
      '**/.tanstack/**', '**/.vercel/**', '**/dist/**', '**/routeTree.gen.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    // docs/architecture.md section 3: @repo/domain is pure.
    files: ['packages/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: impureForDomain }],
    },
  },
  {
    // Sport-free and shared packages never import an app.
    files: ['packages/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['**/apps/**'] }],
    },
  },
)
