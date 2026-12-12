#!/usr/bin/env node
/*
 * One hop of a release, rehearsed on a database that is not production's:
 * the migrations, then the build's own API started here, its row upgrades,
 * and its health. The release job runs it on its one-day copy of `production`
 * for every release that changes the database, and twice for two hops
 * (production to `via`, then `via` to the release): migrations alone would
 * pass a release whose upgrades then refuse the store (docs/operations.md,
 * "Deploying").
 *
 *   node scripts/rehearse-hop.mjs --dist <folder with node.mjs> --migrations <folder>
 *       [--commit <sha>] [--allow-ahead <name,name>] [--logs <folder>] [--port 3460] [--dry]
 *
 * The database is the migrator's: `DATABASE_URL_UNPOOLED` (a copy), or a
 * `pglite://` folder in `DATABASE_URL` (the local proof; one process holds it
 * at a time, so the API starts only after the migrator is done).
 *
 * The API started here gets the copy's address and throwaway secrets made
 * now, and nothing else of the environment: no mail, files, signals or error
 * reporting, and no Neon or Vercel key. Its log goes to a file, never to the
 * job's output: it may hold what production's rows say. `--dry` prints what it
 * would run and runs nothing.
 */

import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync, openSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
function option(name) {
  const at = args.indexOf(`--${name}`)
  return at === -1 ? undefined : args[at + 1]
}
const dry = args.includes('--dry')
const dist = option('dist')
const migrations = option('migrations')
const commit = option('commit') ?? ''
const allowAhead = option('allow-ahead') ?? ''
const logs = resolve(option('logs') ?? join(process.cwd(), 'hop-logs'))
const port = Number(option('port') ?? 3460)

function line(event, fields = {}) {
  console.log(JSON.stringify({ time: new Date().toISOString(), event, ...fields }))
}
function stop(error) {
  line('hop.failed', { error })
  process.exit(1)
}
/** A failure once the API runs: thrown, so the API is stopped before the exit. */
class HopFailed extends Error {}
function fail(error) {
  throw new HopFailed(error)
}

if (dist === undefined || migrations === undefined) {
  stop('Usage: rehearse-hop.mjs --dist <folder> --migrations <folder> [--commit <sha>]')
}
const pooled = process.env.DATABASE_URL ?? ''
const direct = process.env.DATABASE_URL_UNPOOLED ?? ''
const local = pooled.startsWith('pglite://')
if (!dry && !local && direct === '') {
  stop('No database: DATABASE_URL_UNPOOLED (a copy) or a pglite:// DATABASE_URL')
}

const site = `http://127.0.0.1:${String(port)}`
function secret() {
  return randomBytes(32).toString('hex')
}
const admin = secret()

/* What the API process gets: the system's own variables, the copy, throwaway secrets. */
const kept = ['PATH', 'Path', 'HOME', 'USERPROFILE', 'SystemRoot', 'TEMP', 'TMP', 'TMPDIR', 'LANG']
function apiEnvironment() {
  const env = Object.fromEntries(
    kept.filter((name) => process.env[name] !== undefined).map((name) => [name, process.env[name]]),
  )
  return {
    ...env,
    NODE_ENV: 'production',
    PORT: String(port),
    DATABASE_URL: local ? pooled : direct,
    ...(local ? {} : { DATABASE_URL_UNPOOLED: direct }),
    ADMIN_TOKEN: admin,
    AUTH_SECRET: secret(),
    FORWARD_SECRET: secret(),
    AUTH_URL: site,
    APP_URL: site,
  }
}

/** One of this checkout's scripts, its JSON lines passed through; the exit code back. */
function script(name, parameters, env = {}) {
  const shown = `node scripts/${name} ${parameters.join(' ')}`
  if (dry) {
    line('hop.would-run', { command: shown, env: Object.keys(env) })
    return 0
  }
  const result = spawnSync(process.execPath, [join(here, name), ...parameters], {
    env: { ...process.env, ...env },
    encoding: 'utf8',
  })
  /* Their lines are written to be shown: names, counts, codes, no row. */
  process.stdout.write(result.stdout ?? '')
  process.stderr.write(result.stderr ?? '')
  if (
    name === 'migrate.mjs' &&
    parameters[0] === 'upgrade' &&
    /upgrade\.skipped/.test(result.stdout)
  ) {
    return 1
  }
  return result.status ?? 1
}

line('hop.start', { dist, migrations, commit: commit || null, allowAhead: allowAhead || null })

/* Something else on the port would answer for the API: refuse before touching the database. */
if (!dry) {
  const taken = await fetch(`${site}/api/health`).then(
    () => true,
    () => false,
  )
  if (taken) stop(`${site} already answers: choose another --port`)
}

/* 1. The migrations, by this checkout's migrator, from the hop's own folder. */
if (script('migrate.mjs', ['--folder', resolve(migrations)]) !== 0) stop('the migrations failed')

/* 2. That build's API, here, on the same database. */
const entry = join(resolve(dist), 'node.mjs')
let api
if (dry) {
  line('hop.would-run', { command: `node ${entry}`, env: Object.keys(apiEnvironment()) })
} else {
  mkdirSync(logs, { recursive: true })
  const out = openSync(join(logs, `api-${String(port)}.log`), 'a')
  api = spawn(process.execPath, [entry], {
    env: apiEnvironment(),
    stdio: ['ignore', out, out],
    cwd: dirname(resolve(dist)),
  })
  api.on('exit', (code) => {
    if (code !== null && code !== 0) line('hop.api-exit', { code })
  })
}

async function stopApi() {
  if (api === undefined || api.exitCode !== null) return
  api.kill()
  for (let tries = 0; tries < 50 && api.exitCode === null; tries += 1) await wait(100)
}

try {
  if (!dry) {
    let up = false
    for (let tries = 0; tries < 120 && !up; tries += 1) {
      await wait(500)
      if (api.exitCode !== null) fail(`the API stopped (logs in ${logs})`)
      try {
        up = (await fetch(`${site}/api/health`)).status !== 0
      } catch {
        up = false
      }
    }
    if (!up) fail(`the API did not answer on ${site} (logs in ${logs})`)
  }

  /* 3. Its row upgrades: what release.yml asks of the deployment, asked here. */
  if (script('migrate.mjs', ['upgrade'], { APP_URL: site, ADMIN_TOKEN: admin }) !== 0) {
    fail('the row upgrades failed or did not run')
  }

  /* 4. A finished release on this data: current (or ahead by the allowed), nothing pending, writable. */
  const health = ['health', '--url', site, '--expect', 'current']
  if (commit !== '') health.push('--commit', commit)
  if (allowAhead !== '') health.push('--allow-ahead', allowAhead)
  if (script('backend.mjs', health) !== 0) fail('the build is not current on this data')
  line(dry ? 'hop.dry' : 'hop.ok', { dist, commit: commit || null })
} catch (error) {
  if (!(error instanceof HopFailed)) throw error
  await stopApi()
  stop(error.message)
} finally {
  await stopApi()
}
