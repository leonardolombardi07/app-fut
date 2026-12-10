#!/usr/bin/env node
/*
 * Which migration files this checkout adds to a base, and whether it changed
 * one the base already has (docs/backend.md, "Migrations and rollback", rule 4).
 *
 *   node scripts/new-migrations.mjs <git ref>
 *
 * Prints the new `migration.sql` files, one path per line from the repository's
 * root, for Squawk and the rehearsal. Exits 1, naming them on stderr, when a
 * file of the base differs here or is gone: a mistake is a new file. In a pull
 * request the base is the branch it merges into; in the release job, the commit
 * production reports, since what production has applied is what must not change.
 *
 * By folder name and content, not by path: the folder moved once
 * (apps/web/migrations to apps/api/migrations, package 8), and a move is not a change.
 */

import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const here = 'apps/api/migrations'
const places = ['apps/web/migrations', here]
const base = process.argv[2] ?? ''

if (base === '') {
  console.error('Usage: node scripts/new-migrations.mjs <git ref of the base>')
  process.exit(1)
}

function git(parameters) {
  return execFileSync('git', parameters, {
    cwd: root,
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}

try {
  git(['rev-parse', '--verify', '--quiet', `${base}^{commit}`])
} catch {
  console.error(`The base ${base} cannot be read here (a shallow checkout?)`)
  process.exit(1)
}

/* Every migration file of the base: `<folder>/<file>` to its path there. */
const before = new Map()
for (const path of git(['ls-tree', '-r', '--name-only', base, '--', ...places])
  .toString('utf8')
  .split('\n')) {
  const found = /\/([^/]+)\/(migration\.sql|snapshot\.json)$/.exec(path)
  if (found) before.set(`${found[1]}/${found[2]}`, path)
}

const changed = []
for (const [name, path] of before) {
  const file = join(root, here, name)
  /* Compared as bytes: the migrator records a file by the hash of its bytes. */
  if (!existsSync(file) || !git(['show', `${base}:${path}`]).equals(readFileSync(file))) {
    changed.push(name)
  }
}

const added = []
for (const folder of readdirSync(join(root, here), { withFileTypes: true })) {
  if (!folder.isDirectory()) continue
  const name = `${folder.name}/migration.sql`
  if (!before.has(name) && existsSync(join(root, here, name))) added.push(`${here}/${name}`)
}

if (changed.length > 0) {
  console.error(
    `A migration never changes once written (rule 4); a mistake is a new file. Changed or gone since ${base}: ${changed.join(' ')}`,
  )
  process.exit(1)
}
for (const path of added.sort()) console.log(path)
