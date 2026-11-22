import { spawnSync } from 'node:child_process'

/*
 * Regenerates openapi.json. The document is built from TypeScript sources, so
 * this runs the OpenAPI test in "update" mode instead of importing them here.
 */
const result = spawnSync('pnpm', ['exec', 'vitest', 'run', 'src/openapi.test.ts'], {
  env: { ...process.env, UPDATE_OPENAPI: '1' },
  stdio: 'inherit',
  shell: true,
})
process.exit(result.status ?? 1)
