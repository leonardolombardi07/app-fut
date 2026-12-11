#!/usr/bin/env node
/*
 * Sends the browser build's source maps to Sentry, so a browser stack points
 * at source (docs/operations.md, "Errors to Sentry"). Run by release.yml after
 * the web build and its output scan, before the deploy:
 *
 *   node scripts/source-maps-upload.mjs apps/web/.source-maps
 *
 * The folder is what `apps/web/vite/source-maps.ts` left: `release` (the commit
 * the build's events carry), and each script as served at `/assets/...` with
 * its map. They are sent under that release and matched by path
 * (`~/assets/...`, the frames' address without its host), not by debug id: the
 * bare client keeps no `debug_meta` (`apps/web/src/lib/telemetry/sentry.ts`).
 *
 * Sentry's CLI does the sending: the native binary of `@sentry/cli` 3.x for
 * this platform, fetched from the npm registry at one exact version and
 * refused unless its bytes match the integrity pinned here. No package
 * manager runs, so no install script and no other package comes along, and
 * nothing of it is in the lockfile or the build. To move to a newer version,
 * take one at least a week old and its `dist.integrity`
 * (`npm view @sentry/cli-linux-x64@<version> dist.integrity`).
 *
 * Never fails the release: every outcome exits 0, a skip or a failure as a
 * GitHub notice or warning. The errors are still reported without maps, only
 * less readable. Reads `SENTRY_AUTH_TOKEN` (an organization token), and
 * `SENTRY_ORG` and `SENTRY_WEB_PROJECT` (slugs); `SENTRY_URL` points the CLI
 * elsewhere (a local stand-in for a test). Nothing it prints holds the token.
 */

import { spawnSync } from 'node:child_process'
import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const version = '3.8.2'

/** The binary's package per platform (`process.platform`-`process.arch`), and its tarball's sha512. */
const binaries = {
  'linux-x64': {
    name: 'cli-linux-x64',
    integrity:
      'sha512-icx2NoqaxuE4H5khIoRCB/MDX76/kKbDZFvJe/UYloGp9aucxi6c7mk8oDxFvskMFqLfbprQ6RzKH7iILmODQg==',
    file: 'sentry-cli',
  },
  'win32-x64': {
    name: 'cli-win32-x64',
    integrity:
      'sha512-IBX5W2M3Zckpg3zOXfnNoayWTKhVlZN/b7ifO7dRArkOsNRzVa2lNB5M7L28O0/ZYu/8V+SnzCoHVGN9bxRdwg==',
    file: 'sentry-cli.exe',
  },
}

/** Each step's limit: a hung upload must not hold the release. */
const stepTimeout = 120_000

function done(kind, message) {
  console.log(`::${kind}::Source maps: ${message}`)
  process.exit(0)
}

const [folder] = process.argv.slice(2)
if (folder === undefined) done('warning', 'usage: node scripts/source-maps-upload.mjs <folder>')

const token = process.env.SENTRY_AUTH_TOKEN ?? ''
const org = process.env.SENTRY_ORG ?? ''
const project = process.env.SENTRY_WEB_PROJECT ?? ''
const missing = [
  ['SENTRY_AUTH_TOKEN', token],
  ['SENTRY_ORG', org],
  ['SENTRY_WEB_PROJECT', project],
]
  .filter(([, value]) => value === '')
  .map(([name]) => name)
if (missing.length > 0) {
  done(
    'notice',
    `not sent, not set: ${missing.join(' ')} (docs/operations.md, "Errors to Sentry"). Browser stacks stay minified.`,
  )
}

const releaseFile = join(folder, 'release')
if (!existsSync(releaseFile)) done('warning', `${releaseFile} is missing: not sent.`)
const release = readFileSync(releaseFile, 'utf8').trim()
if (!/^[0-9a-f]{7,40}$/.test(release))
  done('warning', `the release "${release}" is not a commit: not sent.`)
const assets = join(folder, 'assets')
const maps = existsSync(assets) ? readdirSync(assets).filter((name) => name.endsWith('.map')) : []
if (maps.length === 0) done('warning', `no map in ${assets}: not sent.`)

/* The seed is personal data and Sentry a third party: no map that carries it leaves. */
const scan = join(dirname(fileURLToPath(import.meta.url)), 'prototype-left-out.mjs')
const withoutToken = { ...process.env }
delete withoutToken.SENTRY_AUTH_TOKEN
const checked = spawnSync(process.execPath, [scan, '--maps', folder], {
  encoding: 'utf8',
  timeout: stepTimeout,
  env: withoutToken,
})
if (checked.status !== 0) {
  console.log(checked.stdout + checked.stderr)
  done('warning', 'the maps carry something of the prototype (above): not sent.')
}

/** The CLI's binary, fetched and checked; a message instead when it cannot be had. */
async function cli() {
  const binary = binaries[`${process.platform}-${process.arch}`]
  if (binary === undefined) return `no pinned binary for ${process.platform}-${process.arch}`
  const url = `https://registry.npmjs.org/@sentry/${binary.name}/-/${binary.name}-${version}.tgz`
  let bytes
  try {
    const answer = await fetch(url, { signal: AbortSignal.timeout(stepTimeout) })
    if (!answer.ok) return `the registry answered ${String(answer.status)} for ${url}`
    bytes = Buffer.from(await answer.arrayBuffer())
  } catch (error) {
    return `could not fetch ${url} (${error instanceof Error ? error.message : String(error)})`
  }
  const integrity = `sha512-${createHash('sha512').update(bytes).digest('base64')}`
  if (integrity !== binary.integrity) return `${url} does not match its pinned integrity: refused`
  const dir = mkdtempSync(join(tmpdir(), 'sentry-cli-'))
  const tarball = join(dir, 'cli.tgz')
  writeFileSync(tarball, bytes)
  const unpacked = spawnSync('tar', ['-xzf', 'cli.tgz'], { cwd: dir, timeout: stepTimeout })
  const path = join(dir, 'package', 'bin', binary.file)
  if (unpacked.status !== 0 || !existsSync(path)) return 'could not unpack the CLI'
  return { path }
}

const found = await cli()
if (typeof found === 'string') done('warning', `${found}. Not sent.`)

/** Runs the CLI; its output is shown as it is (it never prints the token). */
function run(args) {
  const result = spawnSync(found.path, args, {
    encoding: 'utf8',
    timeout: stepTimeout,
    /* No look for a newer CLI: the only host it talks to is Sentry's (SENTRY_URL). */
    env: { ...process.env, SENTRY_AUTH_TOKEN: token, SENTRY_DISABLE_UPDATE_CHECK: 'true' },
  })
  console.log(`$ sentry-cli ${args.join(' ')}`)
  if (result.stdout) console.log(result.stdout.trim())
  if (result.stderr) console.log(result.stderr.trim())
  if (result.error !== undefined) return result.error.message
  return result.status === 0 ? null : `sentry-cli exited ${String(result.status)}`
}

const scope = ['--org', org, '--project', project]
/*
 * The release exists before its files; creating one that exists is a no-op.
 * The upload names the release itself, so it is tried even if this failed.
 */
const created = run(['releases', 'new', ...scope, release])
const uploaded = run([
  'sourcemaps',
  'upload',
  ...scope,
  '--release',
  release,
  '--url-prefix',
  '~/assets',
  '--wait-for',
  '60',
  assets,
])
if (uploaded !== null) {
  const before = created === null ? '' : ` The release could not be created first (${created}).`
  done('warning', `the upload for ${release} failed (${uploaded}).${before}`)
}
if (created !== null) console.log(`The release could not be created first (${created}).`)
done('notice', `${String(maps.length)} maps sent to Sentry under the release ${release}.`)
