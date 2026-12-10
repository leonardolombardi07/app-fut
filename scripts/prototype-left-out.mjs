#!/usr/bin/env node
/*
 * A real build (`VITE_PROTOTYPE=0`) must hold nothing of the prototype in what
 * a browser can fetch: not the seed's photos and pictures (`seed-photos`,
 * `seed-media`, the real group's faces), not the mock server's worker
 * (`mockServiceWorker.js`), and not the chunks of `@repo/mocks`' backend and
 * seed, which hold the real group's data. Two things keep them out: Nitro's
 * `publicAssets` ignore list (`apps/web/vite.config.ts`) and `ensureBackend`
 * testing `import.meta.env.VITE_PROTOTYPE` as a literal
 * (`apps/web/src/lib/data/backend.ts`). This checks the result, after the
 * build and before the deploy (release.yml, preview.yml).
 *
 *   node scripts/prototype-left-out.mjs <build output>
 *
 * The output is Vercel's (`.vercel/output`, whose `static` is served) or
 * Nitro's own (`.output`, whose `public` is). Exits 1 naming each file and what
 * was found in it, never the text around it: the seed is personal data.
 *
 * The markers are strings a minifier keeps (literals and property names), found
 * only in `packages/mocks/src` outside `ids.ts` (which the app imports by value
 * on purpose) and in the mock server's own start. Function names such as
 * `createSeed` are renamed by the minifier and would prove nothing. A marker
 * that a real build needs one day would fail a release, after the API was
 * promoted (the release then rolls it back): pick a new one here, never
 * weaken the check.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

/** What is looked for in the text of each file, and what finding it means. */
const markers = [
  ['mockServiceWorker', "the mock server's worker (msw)"],
  ['mock:db:v', "the mock server's start (backend.ts startMockServer)"],
  ['simulatedChecks', "the mock backend (@repo/mocks' createMockBackend)"],
  ['membership-macacos-leo', "the seed (@repo/mocks' seed.ts)"],
  ['series-macacos-sunday', "the seed's bookings (@repo/mocks' venue-seed.ts)"],
  ['bestPlayersRankingIds', "the real group's export (@repo/mocks' macacos/)"],
  ['weakFootAbility', "the real group's export (@repo/mocks' macacos/)"],
  ['nationalPhoneNumber', "the real group's export (@repo/mocks' macacos/)"],
  ['packages/mocks/src/', 'a source path of @repo/mocks (a source map)'],
]

/** Folders and files of `public` that serve only the prototype. */
const prototypeFolders = new Set(['seed-photos', 'seed-media'])
const prototypeFiles = new Set(['mockServiceWorker.js'])

/** Read as text; anything else (images, fonts, wasm) is only checked by name. */
const textFile = /\.(?:m?js|cjs|css|html?|json|map|txt|xml|svg|webmanifest)$/i

function stop(message) {
  console.error(message)
  process.exit(1)
}

const [output] = process.argv.slice(2)
if (output === undefined) stop('Usage: node scripts/prototype-left-out.mjs <build output>')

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
  if (!textFile.test(path) || statSync(path).size > 50_000_000) continue
  const text = readFileSync(path, 'utf8')
  const found = markers.filter(([marker]) => text.includes(marker))
  if (found.length > 0) {
    problems.push(`${name}: ${found.map(([marker, what]) => `${marker} (${what})`).join(', ')}`)
  }
}

if (problems.length > 0) {
  stop(
    `The build serves what only the prototype may (${String(problems.length)}):\n${problems.map((line) => `  ${line}`).join('\n')}\nA real build is made with VITE_PROTOTYPE=0 (apps/web/vite.config.ts, src/lib/data/backend.ts ensureBackend).`,
  )
}
console.log(
  `Nothing of the prototype in ${served}: ${String(files.length)} files, ${String(scripts.length)} scripts.`,
)
