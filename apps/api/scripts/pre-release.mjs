#!/usr/bin/env node
/*
 * The state before a release, kept as a Neon branch of `production`
 * (`pre-release/<commit>`, 7 days): the release job's way back for data
 * (docs/operations.md, "Rolling back").
 *
 *   node scripts/pre-release.mjs <commit> [--fresh] [--dry]
 *
 * Needs `NEON_API_KEY` and `NEON_PROJECT_ID`; `--dry` prints what it would
 * run and needs neither.
 *
 * - A branch of this commit that exists already is kept, never made again: it
 *   is from an earlier attempt of the same release, made just before that
 *   attempt migrated, so it is the only copy of the state before. Making it
 *   again would copy what that attempt changed. With `--fresh` (the release
 *   found every migration of its own still pending: the earlier attempt
 *   migrated nothing) it is cut again, since the old one misses production's
 *   writes since. A release of row upgrades alone cannot tell, and keeps it.
 * - Every other `pre-release/` branch is deleted once this one exists: one is
 *   kept at a time, since Neon's free plan holds 10 branches per project, root
 *   included. The one kept is the newest state before, and the release
 *   before it was healthy when this one started.
 */

import { spawnSync } from 'node:child_process'

const args = process.argv.slice(2)
const dry = args.includes('--dry')
const commit = args.find((arg) => !arg.startsWith('--')) ?? ''
const project = process.env.NEON_PROJECT_ID ?? ''
const neonctl = 'neonctl@9.15.0'
/* A stand-in for npx, for the local proof only (a script that answers as neonctl would). */
const stand = process.env.PRE_RELEASE_NEONCTL_STUB ?? ''

function line(event, fields = {}) {
  console.log(JSON.stringify({ time: new Date().toISOString(), event, ...fields }))
}
function stop(error) {
  line('pre-release.failed', { error })
  process.exit(1)
}

if (!/^[0-9a-f]{12,40}$/.test(commit)) stop('Usage: pre-release.mjs <commit> [--dry]')
if (!dry && (project === '' || (process.env.NEON_API_KEY ?? '') === '')) {
  stop('NEON_API_KEY or NEON_PROJECT_ID is not set')
}
const name = `pre-release/${commit.slice(0, 12)}`

/** neonctl's JSON answer; its errors name no secret (the key is in the environment). */
function neon(parameters) {
  const command = ['--yes', neonctl, ...parameters, '--project-id', project, '--output', 'json']
  if (dry) {
    line('pre-release.would-run', { command: `npx ${command.join(' ')}` })
    return []
  }
  const result =
    stand === ''
      ? spawnSync('npx', command, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
      : spawnSync(process.execPath, [stand, ...command], { encoding: 'utf8' })
  if (result.status !== 0) stop(`neonctl ${parameters.join(' ')}: ${(result.stderr ?? '').trim()}`)
  try {
    return JSON.parse(result.stdout)
  } catch {
    stop(`neonctl ${parameters.join(' ')} did not answer JSON`)
  }
}

const listed = neon(['branches', 'list'])
const branches = (Array.isArray(listed) ? listed : (listed.branches ?? [])).map((branch) => ({
  id: String(branch.id),
  name: String(branch.name),
  created: branch.created_at ?? null,
}))
const mine = branches.find((branch) => branch.name === name)

const fresh = process.argv.includes('--fresh')
if (mine !== undefined && fresh) {
  /* The earlier attempt migrated nothing: its branch predates production's writes since. */
  neon(['branches', 'delete', mine.id])
  line('pre-release.replaced', { branch: name, reason: 'the earlier attempt migrated nothing' })
}
if (mine !== undefined && !fresh) {
  line('pre-release.kept', {
    branch: name,
    created: mine.created,
    reason: 'made by an earlier attempt of this release, which migrated',
  })
} else {
  const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 19) + 'Z'
  neon([
    'branches',
    'create',
    '--name',
    name,
    '--parent',
    'production',
    '--expires-at',
    expires,
    '--no-secrets',
  ])
  line('pre-release.made', { branch: name, expires })
}

/* One at a time: the others go once this one exists. */
for (const branch of branches) {
  if (branch.name.startsWith('pre-release/') && branch.name !== name) {
    neon(['branches', 'delete', branch.id])
    line('pre-release.deleted', { branch: branch.name })
  }
}
console.log(
  `::notice::The state before this release is the Neon branch ${name}, kept for 7 days (the only pre-release branch).`,
)
