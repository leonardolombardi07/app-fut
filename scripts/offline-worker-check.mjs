#!/usr/bin/env node
/*
 * A real build's offline worker (`/sw.js`, docs/design/offline-day.md) names
 * the files a device keeps to open the app with no connection. It installs
 * all or nothing: one name the deployment does not serve, and no device ever
 * keeps the app, without anyone seeing an error. This reads the lists out of
 * the built worker and checks every name against what is served, after the
 * build and before the deploy, beside `prototype-left-out.mjs`.
 *
 *   node scripts/offline-worker-check.mjs <build output>
 *
 * The output is Vercel's (`.vercel/output`, whose `static` is served) or
 * Nitro's own (`.output`, whose `public` is). It prints what a device fetches
 * at install (the shell) and once a day is held (the day), raw and gzipped.
 */

import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

function stop(message) {
  console.error(message)
  process.exit(1)
}

const [output] = process.argv.slice(2)
if (output === undefined) stop('Usage: node scripts/offline-worker-check.mjs <build output>')

/* Fail closed: a missing output proves nothing. */
const served = ['static', 'public'].map((name) => join(output, name)).find((dir) => existsSync(dir))
if (served === undefined) stop(`${output} has no static/ or public/: not a finished build`)

const workerPath = join(served, 'sw.js')
if (!existsSync(workerPath)) stop(`${served} has no sw.js: the build wrote no offline worker`)
const worker = readFileSync(workerPath, 'utf8')

const start = 'const __OFFLINE_LIST__ = '
const firstLine = worker.slice(0, worker.indexOf('\n'))
if (!firstLine.startsWith(start)) {
  stop(
    'sw.js does not start with its lists: it is the worker that retires (a prototype build), or the build changed shape',
  )
}
let list
try {
  list = JSON.parse(firstLine.slice(start.length).replace(/;$/, ''))
} catch {
  stop('sw.js: its lists are not JSON')
}
for (const key of ['shell', 'day']) {
  if (!Array.isArray(list[key]) || list[key].length === 0) stop(`sw.js: its ${key} list is empty`)
}
if (typeof list.page !== 'string' || typeof list.release !== 'string') {
  stop('sw.js: no page or no release')
}

/* Served by a route, not a file: the release's page check reads it from the deployment. */
const byRoute = new Set(['/manifest.webmanifest'])

/** The file a path is served from: itself, or the page a static host serves for it. */
function fileOf(path) {
  const plain = join(served, path)
  if (existsSync(plain) && statSync(plain).isFile()) return plain
  for (const page of [`${plain}.html`, join(plain, 'index.html')]) {
    if (existsSync(page)) return page
  }
  return undefined
}

const missing = []
function weigh(paths) {
  let raw = 0
  let gzip = 0
  for (const path of paths) {
    if (byRoute.has(path)) continue
    const file = fileOf(path)
    if (file === undefined) {
      missing.push(path)
      continue
    }
    const bytes = readFileSync(file)
    raw += bytes.length
    gzip += gzipSync(bytes).length
  }
  return { raw, gzip }
}

const page = weigh([list.page])
const shell = weigh(list.shell)
const day = weigh(list.day)
if (missing.length > 0) {
  stop(
    `sw.js names ${String(missing.length)} file(s) the build does not serve; no device could keep the app:\n${missing.map((path) => `  ${path}`).join('\n')}`,
  )
}
const both = new Set(list.shell)
const twice = list.day.filter((path) => both.has(path))
if (twice.length > 0) stop(`sw.js: ${String(twice.length)} file(s) are in both lists`)

function size({ raw, gzip }) {
  return `${(raw / 1024).toFixed(0)} KB (${(gzip / 1024).toFixed(0)} KB gzipped)`
}
console.log(`Offline worker, release ${list.release}:`)
console.log(`  page   ${list.page}: ${size(page)}`)
console.log(`  shell  ${String(list.shell.length)} files, ${size(shell)}: fetched at install`)
console.log(`  day    ${String(list.day.length)} files, ${size(day)}: fetched once a day is held`)
