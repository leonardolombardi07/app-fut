#!/usr/bin/env node
/*
 * A real build (`VITE_PROTOTYPE=0`) must hold nothing of the prototype in what
 * a browser can fetch: not the seed's photos and pictures (`seed-photos`,
 * `seed-media`), not the mock server's worker
 * (`mockServiceWorker.js`), and not the chunks of the mock's backend
 * (`@repo/rules`) and seed (`@repo/mocks`), which hold the sample data. Two things keep them out: Nitro's
 * `publicAssets` ignore list (`apps/web/vite.config.ts`) and `ensureBackend`
 * testing `import.meta.env.VITE_PROTOTYPE` as a literal
 * (`apps/web/src/lib/data/backend.ts`). This checks the result, after the
 * build and before the deploy (release.yml, preview.yml).
 *
 *   node scripts/prototype-left-out.mjs <build output>
 *
 * The output is Vercel's (`.vercel/output`, whose `static` is served) or
 * Nitro's own (`.output`, whose `public` is). Exits 1 naming each file and what
 * was found in it, never the text around it: the seed is not the app's to serve.
 *
 * The markers are strings a minifier keeps (literals and property names), found
 * only in `packages/mocks/src` outside `ids.ts` (which the app imports by value
 * on purpose) and in the mock server's own start. Function names such as
 * `createSeed` are renamed by the minifier and would prove nothing. A marker
 * that a real build needs one day would fail a release, after the API was
 * promoted (the release then rolls it back): pick a new one here, never
 * weaken the check.
 *
 * It also fails a served source map: a `.map` file, or a script or style that
 * names one (`sourceMappingURL`). The browser's maps are written hidden and
 * moved out of the output during the build (`apps/web/vite/source-maps.ts`);
 * served, they would hand anyone the source.
 *
 *   node scripts/prototype-left-out.mjs --maps <folder>
 *
 * checks those maps before they go to Sentry (`scripts/source-maps-upload.mjs`):
 * no source of `@repo/mocks` but `ids.ts`, none of `@repo/rules` (the mock's
 * handlers, C22.8 step 8), and none of the seed's markers in
 * their text (the seed is not the app's to send, and Sentry is a third party).
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

/** What is looked for in the text of each file, and what finding it means: the seed's data. */
const markers = [
  ['membership-macacos-leo', "the seed (@repo/mocks' seed.ts)"],
  ['series-macacos-sunday', "the seed's bookings (@repo/mocks' venue-seed.ts)"],
  ['bestPlayersRankingIds', "the older app's export (@repo/mocks' macacos/)"],
  ['weakFootAbility', "the older app's export (@repo/mocks' macacos/)"],
  ['nationalPhoneNumber', "the older app's export (@repo/mocks' macacos/)"],
]

/*
 * The mock server's code, looked for in served files only. A map's
 * `sourcesContent` holds the app's own source whole, and
 * `src/lib/data/backend.ts` names the mock server's start in a branch a real
 * build drops; its `sources` list `ids.ts`, in the app on purpose. The maps
 * are checked by the modules they hold instead (`checkMaps`).
 */
const servedOnly = [
  ['mockServiceWorker', "the mock server's worker (msw)"],
  ['mock:db:v', "the mock server's start (backend.ts startMockServer)"],
  ['simulatedChecks', "the mock backend (@repo/mocks' createMockBackend)"],
  ['packages/mocks/src/', 'a source path of @repo/mocks (a source map)'],
  ['packages/rules/src/', 'a source path of @repo/rules, which the mock runs (a source map)'],
]

/** A comment that points a browser at a map, at the start of a line (as bundlers write it). */
const mapComment = /^(?:\/\/|\/\*)[#@] sourceMappingURL=/m

/** Folders and files of `public` that serve only the prototype. */
const prototypeFolders = new Set(['seed-photos', 'seed-media'])
const prototypeFiles = new Set(['mockServiceWorker.js'])

/** Read as text; anything else (images, fonts, wasm) is only checked by name. */
const textFile = /\.(?:m?js|cjs|css|html?|json|map|txt|xml|svg|webmanifest)$/i

function stop(message) {
  console.error(message)
  process.exit(1)
}

const usage =
  'Usage: node scripts/prototype-left-out.mjs <build output> | --maps <source maps folder>'
const args = process.argv.slice(2)
if (args[0] === '--maps') {
  if (args[1] === undefined) stop(usage)
  checkMaps(args[1])
  process.exit(0)
}
const [output] = args
if (output === undefined) stop(usage)

/** The maps that are to leave for Sentry: none may carry the prototype. */
function checkMaps(folder) {
  if (!existsSync(folder)) stop(`${folder} does not exist: no maps to check`)
  const files = []
  walk(folder, files, [])
  const maps = files.filter((path) => path.endsWith('.map'))
  if (maps.length === 0) stop(`${folder} holds no map: not a finished build`)
  const problems = []
  for (const path of maps) {
    const name = relative(folder, path).split(sep).join('/')
    const text = readFileSync(path, 'utf8')
    const found = markers
      .filter(([marker]) => text.includes(marker))
      .map(([m, what]) => `${m} (${what})`)
    let sources = []
    try {
      const parsed = JSON.parse(text)
      if (Array.isArray(parsed.sources)) sources = parsed.sources
    } catch {
      found.push('not a JSON source map')
    }
    for (const source of sources) {
      if (typeof source !== 'string') continue
      const path = source.split('\\').join('/')
      if (path.includes('packages/mocks/src/') && !path.endsWith('packages/mocks/src/ids.ts')) {
        /* The file's name only: it says which module came along, never its text. */
        found.push(`a source of @repo/mocks (${path.slice(path.indexOf('packages/mocks/src/'))})`)
      }
      if (path.includes('packages/rules/src/')) {
        found.push(`a source of @repo/rules (${path.slice(path.indexOf('packages/rules/src/'))})`)
      }
    }
    if (found.length > 0) problems.push(`${name}: ${found.join(', ')}`)
  }
  if (problems.length > 0) {
    stop(
      `The source maps carry what only the prototype may (${String(problems.length)}); nothing is sent to Sentry:\n${problems.map((line) => `  ${line}`).join('\n')}`,
    )
  }
  console.log(`Nothing of the prototype in the ${String(maps.length)} maps of ${folder}.`)
}

/* Fail closed: a missing or empty output proves nothing and must not pass. */
const served = ['static', 'public'].map((name) => join(output, name)).find((dir) => existsSync(dir))
if (served === undefined) {
  stop(`${output} has no static/ or public/: not a finished build (run it after the build)`)
}

/** Every file under `dir`, and the prototype folders found on the way (not walked into). */
function walk(dir, files, folders) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (prototypeFolders.has(entry.name)) folders.push(path)
      else walk(path, files, folders)
    } else if (entry.isFile()) {
      files.push(path)
    }
  }
}

const files = []
const folders = []
walk(served, files, folders)

const scripts = files.filter((path) => /\.m?js$/i.test(path))
if (scripts.length === 0) stop(`${served} holds no script: not a finished build`)

const problems = []
const servedMaps = []

for (const folder of folders) {
  /* Counted, not listed: the photos' names carry players' ids. */
  const inside = []
  walk(folder, inside, inside)
  problems.push(
    `${relative(output, folder).split(sep).join('/')}/: a prototype folder (${String(inside.length)} files)`,
  )
}

for (const path of files) {
  const name = relative(output, path).split(sep).join('/')
  if (prototypeFiles.has(path.split(sep).at(-1) ?? '')) {
    problems.push(`${name}: a prototype file`)
    continue
  }
  if (/\.map$/i.test(path)) servedMaps.push(`${name}: a source map`)
  if (!textFile.test(path) || statSync(path).size > 50_000_000) continue
  const text = readFileSync(path, 'utf8')
  if (/\.(?:m?js|cjs|css)$/i.test(path) && mapComment.test(text)) {
    servedMaps.push(`${name}: names a source map (sourceMappingURL)`)
  }
  const found = [...markers, ...servedOnly].filter(([marker]) => text.includes(marker))
  if (found.length > 0) {
    problems.push(`${name}: ${found.map(([marker, what]) => `${marker} (${what})`).join(', ')}`)
  }
}

if (servedMaps.length > 0) {
  console.error(
    `The build serves source maps (${String(servedMaps.length)}):\n${servedMaps.map((line) => `  ${line}`).join('\n')}\nThe browser's maps are written hidden and moved to apps/web/.source-maps by apps/web/vite/source-maps.ts.`,
  )
}
if (problems.length > 0) {
  stop(
    `The build serves what only the prototype may (${String(problems.length)}):\n${problems.map((line) => `  ${line}`).join('\n')}\nA real build is made with VITE_PROTOTYPE=0 (apps/web/vite.config.ts, src/lib/data/backend.ts ensureBackend).`,
  )
}
if (servedMaps.length > 0) process.exit(1)
console.log(
  `Nothing of the prototype and no source map in ${served}: ${String(files.length)} files, ${String(scripts.length)} scripts.`,
)
