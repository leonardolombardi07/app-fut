import { spawnSync } from 'node:child_process'

/*
 * Regenerates openapi.json. The document is built from TypeScript sources, so
 * this runs the OpenAPI test in "update" mode instead of importing them here.
 * Only the test that writes the file runs: the rest of the file is parked
 * (AGENTS.md, "Tests: money and trust only"), and its failures say nothing
 * about the document just written.
 */
const writer = '"is up to date with the contract"'
const result = spawnSync('pnpm', ['exec', 'vitest', 'run', 'src/openapi.test.ts', '-t', writer], {
  env: { ...process.env, UPDATE_OPENAPI: '1' },
  stdio: 'inherit',
  shell: true,
})
process.exit(result.status ?? 1)
