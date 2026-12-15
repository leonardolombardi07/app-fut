#!/usr/bin/env node
/*
 * Squawk on the migrations a release would lint, with the one rule both
 * workflows and the checks share (docs/backend.md, "Migrations and rollback").
 *
 *   node scripts/squawk.mjs                    the migrations new to the base
 *   node scripts/squawk.mjs --base <git ref>   the same, against that base
 *   node scripts/squawk.mjs <file>...          these files (the workflows, which list them first)
 *
 * The base is found as `shape-check.mjs` finds it: `--base`, else `SHAPE_BASE`
 * (the rehearsal sets it to the commit production runs), else `origin/main`.
 * Locally the release's own base, the commit production reports, is not known;
 * `origin/main` is what reaches production, and a migration is linted at every
 * check until `main` has it, so nothing reaches `main` unlinted. Every file of
 * the base must be unchanged here too (`new-migrations.mjs`, rule 4).
 *
 * Squawk is the pinned dev dependency, the version the workflows used to fetch,
 * with the repository's `.squawk.toml`. A file whose first line is
 * `-- migrate:no-transaction` runs outside a transaction (scripts/migrate.mjs),
 * so it is linted as one. Exits 1 when any file is refused, naming it.
 */

import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..', '..', '..')
const args = process.argv.slice(2)
const flag = args.indexOf('--base')
const listed = flag === -1 ? args : []

function base() {
  const asked = flag === -1 ? (process.env.SHAPE_BASE ?? '') : (args[flag + 1] ?? '')
  if (asked === 'unknown') {
    console.error('Squawk: the base is unknown, so what is new to it cannot be told.')
    process.exit(1)
  }
  if (asked !== '') return asked
  /* As in shape-check.mjs: the default that cannot be read is said and skipped; a base asked for fails. */
  const readable = spawnSync('git', ['rev-parse', '--verify', '--quiet', 'origin/main^{commit}'], {
    cwd: root,
  })
  if (readable.status !== 0) {
    console.log('Squawk: skipped, origin/main cannot be read here.')
    process.exit(0)
  }
  return 'origin/main'
}

/** The files new to the base, as the release lists them; exits on a changed one. */
function newFiles(ref) {
  const run = spawnSync(process.execPath, [join(here, 'new-migrations.mjs'), ref], {
    cwd: root,
    encoding: 'utf8',
  })
  if (run.status !== 0) {
    console.error(run.stderr.trim())
    process.exit(1)
  }
  return run.stdout.split('\n').filter((line) => line !== '')
}

const against = listed.length > 0 ? '' : base()
const files = listed.length > 0 ? listed : newFiles(against)
if (files.length === 0) {
  console.log(`Squawk: no migration new to ${against}.`)
  process.exit(0)
}

const cli = join(
  dirname(createRequire(import.meta.url).resolve('squawk-cli/package.json')),
  'js',
  'bin',
  'squawk',
)
const refused = []
for (const file of files) {
  const path = join(root, file)
  if (!existsSync(path)) {
    console.error(`Squawk: ${file} is not here.`)
    process.exit(1)
  }
  const outside = readFileSync(path, 'utf8').startsWith('-- migrate:no-transaction')
  const options = [
    '--config',
    join(root, '.squawk.toml'),
    ...(outside ? ['--no-assume-in-transaction'] : []),
  ]
  const run = spawnSync(process.execPath, [cli, ...options, path], { cwd: root, stdio: 'inherit' })
  if (run.status !== 0) refused.push(file)
}

if (refused.length > 0) {
  console.error(`Squawk refused: ${refused.join(' ')}`)
  process.exit(1)
}
console.log(`Squawk: ${files.length} migration file(s) pass.`)
