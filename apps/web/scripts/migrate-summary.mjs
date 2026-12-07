#!/usr/bin/env node
/*
 * What a run of `migrate.mjs` did, as a few lines of markdown that are safe to
 * post where more people read than may read the database: the rehearsal on a
 * copy of production comments on the pull request (.github/workflows/ci.yml).
 *
 *   node scripts/migrate-summary.mjs <file of the migrator's lines> <its exit code>
 *
 * It copies only what it names: a file's name, its number of statements, how
 * long it took, the statement that failed and Postgres's five-character
 * SQLSTATE. Never a line as written, and never an error's text, which may
 * quote a row's value.
 */

import { readFileSync } from 'node:fs'

const [file, code = '1'] = process.argv.slice(2)
const lines = []
for (const text of readFileSync(file, 'utf8').split('\n')) {
  try {
    const parsed = JSON.parse(text)
    if (typeof parsed === 'object' && parsed !== null) lines.push(parsed)
  } catch {
    /* Not one of the migrator's lines: left out. */
  }
}

/** A value copied only when it has the shape it should. */
function name(value) {
  return typeof value === 'string' && /^[0-9]{14}_[a-z0-9_]+$/i.test(value) ? value : '(unnamed)'
}
function count(value) {
  return Number.isSafeInteger(value) ? String(value) : '?'
}
function sqlstate(value) {
  return typeof value === 'string' && /^[0-9A-Z]{5}$/.test(value) ? value : 'none'
}

const out = []
const applied = lines.filter((entry) => entry.event === 'migrate.applied')
const failed = lines.find((entry) => entry.event === 'migrate.failed')
out.push(code === '0' && !failed ? '**Passed.**' : '**Failed.**', '')
if (applied.length > 0) {
  out.push('| Migration | Statements | In a transaction | Time |', '| --- | --- | --- | --- |')
  for (const entry of applied) {
    out.push(
      `| \`${name(entry.name)}\` | ${count(entry.statements)} | ${entry.transaction === false ? 'no' : 'yes'} | ${count(entry.ms)} ms |`,
    )
  }
} else if (!failed) {
  out.push('No migration was pending on the copy.')
}
if (failed) {
  out.push(
    '',
    failed.name === undefined
      ? 'The migrator stopped before applying a file.'
      : `\`${name(failed.name)}\` failed at statement ${count(failed.statement)} (SQLSTATE ${sqlstate(failed.code)}); it left ${failed.transaction === false ? 'the statements before that one' : 'nothing'}.`,
    'The error text is left out here, because it may quote a row of production. Run the migrator against a branch you may read to see it.',
  )
}
if (lines.some((entry) => entry.event === 'migrate.waiting')) {
  out.push('', 'It waited for another migrator first.')
}
console.log(out.join('\n'))
