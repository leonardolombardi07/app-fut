#!/usr/bin/env node
/*
 * The web app built as the release builds it, and the release's scans of it,
 * with no secret and no database (docs/operations.md, "Checks").
 *
 *   node scripts/release-build.mjs
 *
 * `NITRO_PRESET=vercel` and `VITE_PROTOTYPE=0`, as `vercel build --prod` runs
 * it in release.yml (the web project's other variables are not needed to
 * build), then `prototype-left-out.mjs` on what would be served and on the
 * maps that would go to Sentry. The pull request's `release-build` job and
 * the rehearsal (scripts/rehearse.ps1, on the candidate) run this; the check's
 * own build is the prototype and scans nothing.
 *
 * It is a whole web build: run it through the heavy lock. Exits 1 when the
 * build fails or a scan refuses.
 */

import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const web = join(root, 'apps', 'web')
/* pnpm is a .cmd on Windows, reached through a shell; node is called by its own path. */
const shell = process.platform === 'win32'

function run(label, command, args, env = {}) {
  console.log(`== ${label}`)
  const done = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    shell: shell && command === 'pnpm',
    env: { ...process.env, ...env },
  })
  if (done.status !== 0) {
    console.error(`Refused: ${label}.`)
    process.exit(1)
  }
}

run('build the web app as the release does', 'pnpm', ['--filter', '@repo/web', 'build'], {
  NITRO_PRESET: 'vercel',
  VITE_PROTOTYPE: '0',
})
run('nothing of the prototype is served, and no source map', process.execPath, [
  join(root, 'scripts', 'prototype-left-out.mjs'),
  join(web, '.vercel', 'output'),
])
run('the maps for Sentry carry nothing of the prototype', process.execPath, [
  join(root, 'scripts', 'prototype-left-out.mjs'),
  '--maps',
  join(web, '.source-maps'),
])
console.log('The release build passes.')
