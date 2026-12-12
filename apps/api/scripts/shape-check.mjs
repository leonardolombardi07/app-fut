#!/usr/bin/env node
/*
 * The two-release rule for the contract's rows, checked instead of trusted
 * (docs/backend.md, "Migrations and rollback", rule 2).
 *
 *   node scripts/shape-check.mjs [--base <git ref>] [--at <git ref>] [--two-hops]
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
 *
 * `--at <ref>` checks that commit's shape instead of this checkout's: the
 * first of two hops (`via`) is checked from the release's own checkout.
 *
 * `--two-hops` waives one clause, "writes at most the reads of the release it
 * replaces", and nothing else: a release in two hops (docs/operations.md, "Two
 * hops in one release"), where production's build serves no one (gated) or
 * answers with errors the owner accepted (ungated) while the store moves. Each hop
 * must still read what it writes, and no number may go down. The release job
 * passes it for the hop from production to `via` only; the hop from `via` to
 * the release keeps the full rule.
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
const atFlag = args.indexOf('--at')
const at = atFlag === -1 ? '' : (args[atFlag + 1] ?? '')
const twoHops = args.includes('--two-hops')

function line(event, fields = {}) {
  console.log(JSON.stringify({ time: new Date().toISOString(), event, ...fields }))
}

/** The two numbers, as the file states them. */
function shapeOf(source) {
  const found = /rowShape\s*=\s*\{\s*reads:\s*(\d+)\s*,\s*writes:\s*(\d+)\s*\}/.exec(source)
  return found ? { reads: Number(found[1]), writes: Number(found[2]) } : undefined
}

function git(parameters) {
  return execFileSync('git', parameters, {
    cwd: here,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  })
}

/** A commit's `store.ts`, where it was then: before package 8 the API lived in the web app. */
function storeAt(ref) {
  try {
    return git(['show', `${ref}:./../src/store.ts`])
  } catch {
    try {
      return git(['show', `${ref}:./../../web/src/lib/server/store.ts`])
    } catch {
      return undefined
    }
  }
}

if (atFlag !== -1 && !/^[0-9a-f]{7,40}$/.test(at)) {
  line('shape.failed', { error: '--at takes a commit' })
  process.exit(1)
}
const nowSource =
  at === '' ? readFileSync(join(here, '..', 'src', 'store.ts'), 'utf8') : storeAt(at)
const now = nowSource === undefined ? undefined : shapeOf(nowSource)
if (now === undefined) {
  line('shape.failed', {
    error: 'rowShape = { reads: N, writes: M } was not found in store.ts: this check reads it',
  })
  process.exit(1)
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
const baseSource = storeAt(base)
before = baseSource === undefined ? undefined : shapeOf(baseSource)
/* A base from before the guard existed: every row was of the first shape. */
before ??= { reads: 1, writes: 1 }

const problems = []
const waived = twoHops && now.writes > before.reads
if (now.writes > before.reads && !twoHops) {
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
line('shape.ok', {
  base,
  ...(at === '' ? {} : { at }),
  before,
  now,
  ...(waived ? { waived: "writes above the base's reads: two hops" } : {}),
})
