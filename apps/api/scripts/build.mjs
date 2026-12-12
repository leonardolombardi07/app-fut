#!/usr/bin/env node
/*
 * The API's build: one bundle with two entries, and the same bundle as a
 * Vercel function.
 *
 *   node scripts/build.mjs [--development]
 *
 * - `dist/node.mjs`: the plain Node server (`pnpm --filter @repo/api start`).
 * - `dist/vercel.mjs`: the Vercel function's handler.
 * - `.vercel/output`: Vercel's Build Output API (v3), which `vercel build`
 *   takes as it is: one function that answers every path, in `gru1` (Sao
 *   Paulo, next to Neon in sa-east-1).
 *
 * What the code reads of the build is compiled in as `__BUILD__` and read
 * only in `src/build.ts`: the commit, the migrations it expects, and whether
 * this is a development build (`--development`, the only kind that writes
 * emailed links to the log).
 */

import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'rolldown'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const development = process.argv.includes('--development')

function commitOf() {
  const vercel = process.env.VERCEL_GIT_COMMIT_SHA
  if (vercel !== undefined && vercel !== '') return vercel.slice(0, 12)
  try {
    return execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { encoding: 'utf8' }).trim()
  } catch {
    return ''
  }
}

function migrationsOf() {
  const folder = join(root, 'migrations')
  if (!existsSync(folder)) return []
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(folder, entry.name, 'migration.sql')))
    .map((entry) => entry.name)
    .sort()
}

const dist = join(root, 'dist')
const output = join(root, '.vercel', 'output')
rmSync(dist, { recursive: true, force: true })
rmSync(output, { recursive: true, force: true })

await build({
  cwd: root,
  input: { node: 'src/node.ts', vercel: 'src/vercel.ts' },
  platform: 'node',
  /* Local development only, and it reads its own files from its folder: never bundled. */
  external: ['@electric-sql/pglite'],
  transform: {
    define: {
      __BUILD__: JSON.stringify({ commit: commitOf(), migrations: migrationsOf(), development }),
    },
  },
  output: {
    dir: dist,
    format: 'esm',
    /* Less to read and compile on a cold start; the maps keep stack traces readable. */
    minify: true,
    sourcemap: true,
    entryFileNames: '[name].mjs',
    chunkFileNames: 'chunks/[name]-[hash].mjs',
  },
  logLevel: 'warn',
})

const fn = join(output, 'functions', 'index.func')
mkdirSync(fn, { recursive: true })
cpSync(dist, fn, { recursive: true })
writeFileSync(
  join(fn, '.vc-config.json'),
  JSON.stringify(
    {
      runtime: 'nodejs24.x',
      handler: 'vercel.mjs',
      launcherType: 'Nodejs',
      shouldAddHelpers: false,
      shouldAddSourcemapSupport: true,
      supportsResponseStreaming: true,
      regions: ['gru1'],
    },
    null,
    2,
  ),
)
writeFileSync(
  join(output, 'config.json'),
  JSON.stringify({ version: 3, routes: [{ src: '/(.*)', dest: '/index' }] }, null, 2),
)
console.log(
  JSON.stringify({
    time: new Date().toISOString(),
    event: 'api.built',
    development,
    files: readdirSync(dist).length,
  }),
)
