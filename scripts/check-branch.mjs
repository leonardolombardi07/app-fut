#!/usr/bin/env node
/*
 * The light check of a session's own branch (`pnpm check:branch`): the parts
 * of `pnpm check` that the branch's changes can affect, and nothing it cannot
 * fail. The full `pnpm check` on `staging` stays the gate before a push
 * (docs/operations.md, "Checks").
 *
 *   pnpm check:branch           run it
 *   pnpm check:branch --plan    say what it would run, and the memory to ask the lock for
 *   pnpm check:branch --base <ref>   compare with <ref> instead of the merge base with `staging`
 *
 * What changed: every file that differs between the merge base with `staging`
 * and the working tree, committed or not, untracked files included.
 *
 * The promise: it never passes a change that the full check would fail
 * because of that change. A package none of whose files, and none of whose
 * workspace dependencies' files, changed gives the full check the same result
 * as at the merge base, so it is skipped and named. Everything else runs as in
 * the full check:
 * - lint, then type-check and build together, for every package that changed
 *   and every package that depends on one (turbo replays a task whose inputs it
 *   has seen, as in the full check);
 * - the money and trust suite when `@repo/domain`, `@repo/rules`, `@repo/mocks`
 *   or `@repo/api` is among them (the suite lives in domain and mocks and runs
 *   the handlers of rules; the API runs those handlers and read rules, so a
 *   change there runs it too);
 * - the route-tree guard when `@repo/web` is among them (its build regenerates
 *   the tree);
 * - the share cards' check (`share-cards.ts --check`) when `@repo/web` is
 *   among them. What draws a card is spread wide: the templates and the
 *   script in the web app, the texts in `@repo/i18n`, the colours in
 *   `@repo/design-tokens`, the fonts and resvg in the web app's dependencies.
 *   Rather than list those and risk missing one, it runs whenever the web app
 *   is affected, which every package change makes it; it takes seconds;
 * - the lint of the root scripts when `scripts/` changed;
 * - the lockfile against every manifest (`pnpm install --frozen-lockfile`,
 *   lockfile only, about a second) when any package changed: a package's own
 *   `package.json` is light, and the release installs frozen;
 * - `pnpm db:check` when `@repo/api` is among them: the migrations' journal,
 *   the row shape, that no migration of `origin/main` changed, and Squawk on
 *   the new ones, as the release refuses them (`apps/api/scripts/squawk.mjs`).
 * Every package depends on nothing outside its own folder and its declared
 * workspace dependencies (lint refuses an app import in a package; the web
 * app reads `@repo/i18n` and `@repo/design-tokens` by path, both declared).
 *
 * The web app depends on every package, so a change to any package runs the
 * web app's lint, type-check and build: the build is the only proof of what
 * bundling refuses and `tsc` accepts (a server-only `?bytes` import in browser
 * code, a message id in two areas, an asset that is not there). Only a change
 * to `apps/api` alone, or to `scripts/` alone, is light.
 *
 * Paths it cannot reason about send it to the full `pnpm check`: anything at
 * the root but `scripts/`, `docs/`, `.github/`, `.claude/` and top-level
 * markdown (the lockfile, `package.json`, `turbo.json`, `eslint.config.js`,
 * `.gitignore`, which eslint reads, and any file not known here), and a folder
 * under `apps/` or `packages/` that is not a workspace package. `docs/`,
 * `.github/`, `.claude/` and top-level markdown are read by no part of
 * `pnpm check`; a diff of only those needs no check.
 *
 * All phases run even after one fails, so one hold of the heavy lock reports
 * every failure; it exits 1 if any failed.
 */

import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const shell = process.platform === 'win32'

/*
 * The most memory the run can take, in MB, for `HEAVY_PEAK_MB` (heavy-lock.sh).
 * Measured on 2026-12-12 (the notes' w25-light-check.md), with a margin.
 */
const peakMb = { full: 5632, web: 5632, api: 2048, scripts: 1024 }

/** The release's `pnpm install --frozen-lockfile`, without installing: refuses a stale lockfile. */
const lockfileCheck = ['install', '--frozen-lockfile', '--lockfile-only', '--ignore-scripts']

/** Paths that no part of `pnpm check` reads. */
const inert = [/^docs\//, /^\.github\//, /^\.claude\//, /^[^/]+\.md$/]

function git(args) {
  const run = spawnSync('git', args, { cwd: root, encoding: 'utf8' })
  return run.status === 0 ? run.stdout : undefined
}

function argValue(name) {
  const index = process.argv.indexOf(name)
  return index === -1 ? undefined : process.argv[index + 1]
}

function mergeBase() {
  const given = argValue('--base')
  if (given !== undefined) return git(['merge-base', 'HEAD', given])?.trim()
  for (const ref of ['staging', 'origin/staging']) {
    const base = git(['merge-base', 'HEAD', ref])?.trim()
    if (base !== undefined && base !== '') return base
  }
  return undefined
}

function changedFiles(base) {
  // Both sides of a rename: the old path changed too.
  const diff = git(['diff', '--name-only', '--no-renames', '-z', base])
  const untracked = git(['ls-files', '--others', '--exclude-standard', '-z'])
  if (diff === undefined || untracked === undefined) return undefined
  return [...new Set([...diff.split('\0'), ...untracked.split('\0')].filter(Boolean))].sort()
}

/** The workspace packages (`pnpm-workspace.yaml`: `apps/*`, `packages/*`). */
function workspace() {
  const packages = []
  for (const folder of ['apps', 'packages']) {
    for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
      const manifest = join(root, folder, entry.name, 'package.json')
      if (!entry.isDirectory() || !existsSync(manifest)) continue
      const json = JSON.parse(readFileSync(manifest, 'utf8'))
      const deps = { ...json.dependencies, ...json.devDependencies, ...json.peerDependencies }
      packages.push({
        name: json.name,
        dir: `${folder}/${entry.name}`,
        deps: Object.keys(deps),
        scripts: Object.keys(json.scripts ?? {}),
      })
    }
  }
  const names = new Set(packages.map((pkg) => pkg.name))
  for (const pkg of packages) pkg.deps = pkg.deps.filter((dep) => names.has(dep))
  return packages
}

/** Sorts the changed files into packages, root scripts, inert paths and reasons for the full check. */
function classify(files, packages) {
  const changed = new Set()
  const full = []
  const inertFiles = []
  let scripts = false
  for (const file of files) {
    const pkg = packages.find((candidate) => file.startsWith(`${candidate.dir}/`))
    if (pkg !== undefined) changed.add(pkg.name)
    else if (file.startsWith('scripts/')) scripts = true
    else if (inert.some((pattern) => pattern.test(file))) inertFiles.push(file)
    else if (/^(apps|packages)\//.test(file)) full.push(`${file} is in no workspace package`)
    else full.push(`${file} is a root file the light check cannot reason about`)
  }
  return { changed, full, inertFiles, scripts }
}

/** The changed packages and every package that depends on one, directly or not. */
function affectedBy(changed, packages) {
  const affected = new Set(changed)
  let grew = true
  while (grew) {
    grew = false
    for (const pkg of packages) {
      if (!affected.has(pkg.name) && pkg.deps.some((dep) => affected.has(dep))) {
        affected.add(pkg.name)
        grew = true
      }
    }
  }
  return affected
}

function run(label, command, args) {
  console.log(`\n=== ${label}: ${[command, ...args].join(' ')}`)
  const started = Date.now()
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', shell })
  const seconds = Math.round((Date.now() - started) / 1000)
  const passed = result.status === 0
  console.log(`=== ${label}: ${passed ? 'passed' : 'FAILED'} (${String(seconds)} s)`)
  return { label, passed, seconds }
}

function main() {
  const planOnly = process.argv.includes('--plan')
  const base = mergeBase()
  const files = base === undefined ? undefined : changedFiles(base)
  if (base === undefined || files === undefined) {
    return fullCheck(planOnly, ['no merge base with staging (or the --base given) was found'])
  }
  const packages = workspace()
  const { changed, full, inertFiles, scripts } = classify(files, packages)
  console.log(
    `Light check against ${base.slice(0, 12)} (merge base), ${String(files.length)} changed file(s).`,
  )
  if (full.length > 0) return fullCheck(planOnly, full)

  const affected = affectedBy(changed, packages)
  const names = packages.map((pkg) => pkg.name).filter((name) => affected.has(name))
  const skipped = packages.map((pkg) => pkg.name).filter((name) => !affected.has(name))
  const web = affected.has('@repo/web')
  const api = affected.has('@repo/api')
  const suite = ['@repo/domain', '@repo/rules', '@repo/mocks', '@repo/api'].some((name) => affected.has(name))
  const peak = web ? peakMb.web : affected.size > 0 ? peakMb.api : scripts ? peakMb.scripts : 0

  console.log(`Changed packages: ${[...changed].sort().join(', ') || 'none'}`)
  console.log(`Checked (changed, or depending on one): ${names.join(', ') || 'none'}`)
  console.log(`NOT checked, unchanged with their dependencies: ${skipped.join(', ') || 'none'}`)
  console.log(`Root scripts lint: ${scripts ? 'yes' : 'NOT run, scripts/ unchanged'}`)
  console.log(
    `Money and trust suite: ${suite ? 'yes' : 'NOT run, @repo/domain, @repo/rules, @repo/mocks and @repo/api unaffected'}`,
  )
  console.log(`Route-tree guard: ${web ? 'yes' : 'NOT run, @repo/web unaffected'}`)
  console.log(`Lockfile check: ${changed.size > 0 ? 'yes' : 'NOT run, no package changed'}`)
  console.log(`Migrations (db:check, Squawk): ${api ? 'yes' : 'NOT run, @repo/api unaffected'}`)
  console.log(`Share cards check: ${web ? 'yes' : 'NOT run, @repo/web unaffected'}`)
  if (inertFiles.length > 0) {
    console.log(`Read by no part of pnpm check: ${inertFiles.join(', ')}`)
  }
  if (peak === 0) {
    console.log('\nNothing to check: no file the check reads changed. No heavy lock needed.')
    return 0
  }
  console.log(`Memory to ask the heavy lock for: HEAVY_PEAK_MB=${String(peak)}`)
  if (planOnly) return 0

  const filters = names.map((name) => `--filter=${name}`)
  const results = []
  if (changed.size > 0) results.push(run('lockfile check', 'pnpm', lockfileCheck))
  if (names.length > 0) {
    // As in the full check: lint first, then type-check beside the build.
    results.push(run('lint', 'pnpm', ['exec', 'turbo', 'run', 'lint', '--continue', ...filters]))
    /*
     * Read from the cache, never written: writing the web build's outputs
     * kept turbo alive about 100 s after the build ended (measured 2026-12-12).
     * The price: the full check on `staging` rebuilds what a branch built,
     * which it does anyway whenever `staging` moved since the branch's base.
     */
    results.push(
      run('type-check and build', 'pnpm', [
        'exec',
        'turbo',
        'run',
        'build',
        'typecheck',
        '--continue',
        '--cache=local:r',
        ...filters,
      ]),
    )
  }
  if (scripts) {
    results.push(run('root scripts lint', 'pnpm', ['exec', 'turbo', 'run', 'lint-root']))
  }
  if (suite) results.push(run('money and trust suite', 'pnpm', ['test:money-trust']))
  if (api) results.push(run('migrations (db:check, Squawk)', 'pnpm', ['db:check']))
  if (web) {
    results.push(
      run('route-tree guard', 'git', [
        'diff',
        '--exit-code',
        '--',
        'apps/web/src/routeTree.gen.ts',
      ]),
    )
    results.push(run('share cards check', 'node', ['apps/web/scripts/share-cards.ts', '--check']))
  }

  const failed = results.filter((result) => !result.passed)
  console.log('\n=== Light check summary')
  for (const result of results) {
    console.log(
      `${result.passed ? 'passed' : 'FAILED'}  ${result.label} (${String(result.seconds)} s)`,
    )
  }
  if (skipped.length > 0) console.log(`NOT checked, unaffected: ${skipped.join(', ')}`)
  console.log(failed.length === 0 ? 'Light check passed.' : 'Light check FAILED.')
  return failed.length === 0 ? 0 : 1
}

function fullCheck(planOnly, reasons) {
  console.log(
    'The light check cannot vouch for this change; it runs the full `pnpm check`, because:',
  )
  for (const reason of reasons) console.log(`- ${reason}`)
  console.log(`Memory to ask the heavy lock for: HEAVY_PEAK_MB=${String(peakMb.full)}`)
  if (planOnly) return 0
  return run('full check', 'pnpm', ['check']).passed ? 0 : 1
}

process.exitCode = main()
