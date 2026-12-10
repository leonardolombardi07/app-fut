#!/usr/bin/env node
/*
 * The two-release rule for the contract's rows, checked instead of trusted
 * (docs/backend.md, "Migrations and rollback", rule 2).
 *
 *   node scripts/shape-check.mjs [--base <git ref>]
 *
 * `rowShape` in `src/store.ts` has `reads` (the newest row shape a
 * build understands) and `writes` (the shape its commands produce). The store
 * refuses writes from a build whose `reads` is below the newest shape written.
 * So a release may only write a shape that the release it replaces already
 * reads: otherwise its first write (or its row upgrades, which run before it
 * is promoted) turns the build still serving read-only, and a rollback too.
 *
 * It compares this checkout with a base: the release this one replaces. In a
 * pull request that is the target branch; in the release job, the commit
 * production reports. With no `--base` and no `SHAPE_BASE` it is `origin/main`,
 * and where that cannot be read the check says so and passes: a base that was
 * asked for and cannot be read fails.
 *
 * The base `unknown` fails: the release job passes it when production's commit
 * could not be learned. Comparing with anything else would be a guess at what
 * production reads, and in the release job `origin/main` is the commit being
 * released, so the check would compare a build with itself.
 */

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const flag = args.indexOf('--base')
const asked = flag === -1 ? (process.env.SHAPE_BASE ?? '') : (args[flag + 1] ?? '')
const base = asked === '' ? 'origin/main' : asked

function line(event, fields = {}) {
  console.log(JSON.stringify({ time: new Date().toISOString(), event, ...fields }))
}

/** The two numbers, as the file states them. */
function shapeOf(source) {
  const found = /rowShape\s*=\s*\{\s*reads:\s*(\d+)\s*,\s*writes:\s*(\d+)\s*\}/.exec(source)
  return found ? { reads: Number(found[1]), writes: Number(found[2]) } : undefined
}

const now = shapeOf(readFileSync(join(here, '..', 'src', 'store.ts'), 'utf8'))
if (now === undefined) {
  line('shape.failed', {
    error: 'rowShape = { reads: N, writes: M } was not found in store.ts: this check reads it',
  })
  process.exit(1)
}

function git(parameters) {
  return execFileSync('git', parameters, {
    cwd: here,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  })
}

if (base === 'unknown') {
  line('shape.failed', {
    now,
    error:
      'The commit production runs is unknown, so the row shape cannot be checked against what it reads: get the API\'s public address answering /api/health with its commit, then run the release again (docs/operations.md, "Deploying")',
  })
  process.exit(1)
}

let before
try {
  git(['rev-parse', '--verify', '--quiet', `${base}^{commit}`])
} catch {
  if (asked === '') {
    line('shape.skipped', { reason: `${base} cannot be read here`, now })
    process.exit(0)
  }
  line('shape.failed', { error: `The base ${base} cannot be read (a shallow checkout?)`, now })
  process.exit(1)
}
try {
  before = shapeOf(git(['show', `${base}:./../src/store.ts`]))
} catch {
  /* A base from before the API was its own app (package 8) kept it in the web app. */
  try {
    before = shapeOf(git(['show', `${base}:./../../web/src/lib/server/store.ts`]))
  } catch {
    before = undefined
  }
}
/* A base from before the guard existed: every row was of the first shape. */
before ??= { reads: 1, writes: 1 }

const problems = []
if (now.writes > before.reads) {
  problems.push(
    `writes ${String(now.writes)} is above the reads ${String(before.reads)} of the release it replaces: ship the release that reads the new shape first, and raise writes in the one after`,
  )
}
if (now.writes > now.reads) problems.push('writes is above reads: a build must read what it writes')
if (now.reads < before.reads || now.writes < before.writes) {
  problems.push('a number went down: neither ever does')
}

if (problems.length > 0) {
  line('shape.failed', { base, before, now, error: problems.join('; ') })
  process.exit(1)
}
line('shape.ok', { base, before, now })
