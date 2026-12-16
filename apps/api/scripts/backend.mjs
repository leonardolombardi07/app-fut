#!/usr/bin/env node
/*
 * The operator's commands for the real API, over `/api/admin/*`.
 *
 *   node scripts/backend.mjs health                   what /api/health says (no token needed)
 *       [--expect current] [--commit <sha>]           and fail unless it is a finished release:
 *       [--web-commit <sha>]                          that status, that build, no row upgrade
 *                                                     pending, rows writable (the release job);
 *                                                     asked through the web app's address,
 *                                                     also that the web app is that build
 *                                                     and vouches for its visitors (forward)
 *       [--allow-ahead <name,name>]                   accept `ahead` when the database's extra
 *                                                     migrations are only these (the first
 *                                                     of two hops, built before them)
 *   node scripts/backend.mjs page [--path /]          load a page of the web app as a browser would
 *       [--marker <text>]                             first: 200, HTML, the text in it, and its own
 *                                                     scripts and styles answering 200 (no token
 *                                                     needed; the release and preview gate)
 *   node scripts/backend.mjs setup                   make sure of the store's row, clear old events
 *                                                     (the tables are made by scripts/migrate.mjs)
 *   node scripts/backend.mjs person <first> [last]    add a person; prints their claim link: opened
 *                                                     by someone signed in, it makes them that
 *                                                     person (once, within 7 days)
 *                                                     A claim link is printed on the web app's
 *                                                     address, as the API names it (AUTH_URL).
 *                                                     An API from before C27.19 names none:
 *                                                     then give it with --web <origin> or
 *                                                     WEB_URL, or name the web app as the site
 *   node scripts/backend.mjs people                   list everyone
 *   node scripts/backend.mjs link <playerId>          a new claim link for someone
 *       [--rebind]                                    even if an account has them: that account
 *                                                     loses the player and is signed out
 *   node scripts/backend.mjs seed                     the prototype's sample data, into an empty store
 *                                                     of a deployment with SEED_ALLOWED=1 (previews)
 *
 * Moving data, and coming back from a mistake (docs/operations.md):
 *
 *   node scripts/backend.mjs export [--out <file>]    everything, one JSON record per line: rows,
 *                                                     the command log, uploads, sessions,
 *                                                     accounts (ids of their ways in, no tokens);
 *                                                     with --out, its erasures and forgets beside
 *                                                     it (<file>.erasures.ndjson, ids and times)
 *   node scripts/backend.mjs import <file> [--erasures <later list or export>]
 *                                                     load an export into an empty, migrated store;
 *                                                     nothing else writes meanwhile, and the same
 *                                                     file run again picks up where it stopped;
 *                                                     then every erasure and forget on the list is
 *                                                     applied again
 *   node scripts/backend.mjs import --abandon         give up an import: empty what it loaded
 *   node scripts/backend.mjs upgrades                 which row upgrades are known and pending
 *   node scripts/backend.mjs prune                    drop the subject log past 30 days (daily, by
 *                                                     subjects-prune.yml); a device holding less
 *                                                     reads its subjects whole
 *   node scripts/backend.mjs erasures                 who asked to be erased and when it is due, and the
 *                                                     erasures and forgotten guests still being finished
 *                                                     (ids and times only)
 *   node scripts/backend.mjs erase <personId> --reason "..."
 *                                                     erase now, no grace: a guardian's request or one
 *                                                     by email the person confirmed (operations.md)
 *       [--leave-groups]                              even as a group's only organizer, which then
 *                                                     has none until `organizer`
 *   node scripts/backend.mjs forget <playerId> --as <personId> --reason "..."
 *                                                     forget a guest for their family, as an organizer
 *                                                     of its group who agreed
 *   node scripts/backend.mjs organizer <groupId> <playerId> --reason "..."
 *                                                     make the person linked to that Player an organizer
 *                                                     of the group (they agreed by the contact)
 *   node scripts/backend.mjs restore <command> <id> --as <personId>
 *                                                     bring back what was deleted, on request: a
 *                                                     pelada, championship, group, venue, member,
 *                                                     venue photo or media note (restoreSession ...),
 *                                                     as someone who may (an organizer of its group)
 *   node scripts/backend.mjs erasures reapply <file>  apply again every erasure and forget a later export
 *                                                     (or the .erasures.ndjson beside it) lists
 *   node scripts/backend.mjs erasures run [--through <step>]
 *                                                     day 8 of each request to be erased, and the
 *                                                     finish of every erasure logged (daily, by
 *                                                     erasures.yml); exit 1 when one is held or failed
 *   node scripts/backend.mjs shadow [--days <n>]      what the scoped runner's shadow saw (C22.8 step 6):
 *                                                     counts by command, the money and trust commands
 *                                                     not seen yet, and whether the window is clean
 *   node scripts/backend.mjs replay <file> --after <seq> [--skip <seq,seq>] [--dry]
 *                                                     send again the commands of an export that
 *                                                     came after <seq>, with the ids they got then;
 *                                                     refused until the epoch has been changed
 *   node scripts/backend.mjs epoch                    start a new timeline: straight after a restore,
 *                                                     before anything is sent again, and once more
 *                                                     when the replay is done
 *   node scripts/backend.mjs store                    which store serves (rows or typed) and how far
 *                                                     the typed tables have got
 *   node scripts/backend.mjs verify                   compare what store_rows and the typed tables
 *                                                     hold, by digest, in one snapshot; typed tables
 *                                                     behind (an import not yet synced) are not
 *                                                     compared: it says so first and last, exit 1
 *   node scripts/backend.mjs move                     serve from the typed tables (copy, verify, switch:
 *                                                     one transaction; a mismatch changes nothing)
 *   node scripts/backend.mjs move --back              serve from store_rows again (only while it is
 *                                                     kept current: this release); refused within a
 *                                                     day of a page reading by subject, unless
 *                                                     --web-rolled-back says that web build is gone
 *   node scripts/backend.mjs files copy [--apply]     copy the files Postgres holds to the S3 file
 *                                                     store (FILES_S3_*), never over one there;
 *                                                     without --apply it only says what it would do
 *   node scripts/backend.mjs files prune [--apply]    delete from Postgres the files the store holds
 *                                                     at the same size; reads find them there
 *
 * The checks the prototype only pretends to make (C23.6: refused by the real API since then):
 *
 *   node scripts/backend.mjs simulated                what they already wrote, reading only:
 *       [--file <export>]                             players marked identity-verified, and Pix
 *                                                     payments to the pot recorded by their own payer
 *                                                     (the identity flag is cleared by the release's
 *                                                     row upgrade, 20261210_identity_unverified);
 *                                                     with --file, counted in an export instead,
 *                                                     with no site or token
 *   node scripts/backend.mjs reverse-pix <entryId> --as <playerId> [--apply]
 *                                                     reverse one such payment as that organizer of
 *                                                     its group: a new reversal row, the payment stays
 *                                                     in the log; without --apply it only says what it
 *                                                     would do
 *
 * Finding out what happened (docs/operations.md):
 *
 *   node scripts/backend.mjs find <code>              everything about one request: the code a
 *                                                     failure notice shows, or a whole request id
 *   node scripts/backend.mjs commands [filters]       the applied commands, newest last
 *   node scripts/backend.mjs events [filters]         refusals, server failures, browser reports
 *
 * Filters: --around <time> [--window <minutes, default 15>] | --since <time> --until <time>,
 * --person <name or playerId>, --name <command>, --command <commandId>, --request <code>,
 * --kind <refused|error|client|client.error|client.vitals|client.data> (events), --limit <n, default 50>,
 * --json. A time is `20:10` (today), `2026-12-07 20:10` or ISO, read in this machine's time zone.
 *
 * The site comes from `--url <origin>` or `APP_URL` (the API's address or the
 * web app's, which passes `/api/*` on); the token from
 * `ADMIN_TOKEN`, never from an argument, so it stays out of the shell's history.
 * A deployment behind Vercel's protection (a preview, a release not yet
 * promoted) is reached with `VERCEL_AUTOMATION_BYPASS_SECRET` set.
 */

import { Buffer } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import { createReadStream, createWriteStream, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { URL, URLSearchParams } from 'node:url'

const args = process.argv.slice(2)
const options = new Map()
const positional = []
const switches = new Set([
  'json',
  'dry',
  'abandon',
  'rebind',
  'back',
  'apply',
  'web-rolled-back',
  'leave-groups',
])
for (let index = 0; index < args.length; index += 1) {
  const arg = args[index]
  if (arg.startsWith('--')) {
    const name = arg.slice(2)
    if (switches.has(name)) {
      options.set(name, true)
    } else {
      options.set(name, args[index + 1])
      index += 1
    }
  } else {
    positional.push(arg)
  }
}
const site = (options.get('url') ?? process.env.APP_URL ?? '').replace(/\/+$/, '')
/** The web app's address, for the claim links of an API that does not name it. */
const web = (options.get('web') ?? process.env.WEB_URL ?? '').replace(/\/+$/, '')
const token = process.env.ADMIN_TOKEN ?? ''
const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET ?? ''
/** Sent with every request: lets automation through Vercel's deployment protection. */
const passage = bypass === '' ? {} : { 'x-vercel-protection-bypass': bypass }
const [action, ...rest] = positional
const asJson = options.get('json') === true

function stop(message) {
  console.error(message)
  process.exit(1)
}

const usage = `Usage: node scripts/backend.mjs [--url <origin>] <action>
  health | page | setup | person <first> [last] | people | link <playerId> | seed
  (person, link and seed print a claim link: --web <origin> for an API before C27.19)
  export [--out <file>] | import <file> [--erasures <file>] | upgrades | prune | epoch | store | verify | move [--back]
  files copy|prune [--apply]
  erasures run [--through command|rows|log|files|sign-in|account]
  shadow [--days <n>]
  replay <file> --after <seq> [--skip <seq,seq>] [--dry]
  simulated [--file <export>] | reverse-pix <entryId> --as <playerId> [--apply]
  find <code> | commands [filters] | events [filters]
Filters: --around <time> [--window <min>] | --since <time> --until <time>, --person <name|id>,
  --name <command>, --command <commandId>, --request <code>, --kind <kind>, --limit <n>, --json`

/* Counting in an export file reads the file alone: no site, no token. */
const offline = action === 'simulated' && typeof options.get('file') === 'string'

if (action === undefined) stop(usage)
if (site === '' && !offline)
  stop('Name the site with --url or APP_URL, e.g. --url http://localhost:3100')
/* Checked before a link is made: making one ends the player's earlier links. */
const printsLink = action === 'person' || action === 'link' || action === 'seed'
if (printsLink && web !== '' && !/^https?:\/\/[^/?#]+$/.test(web)) {
  stop(`--web (or WEB_URL) is the web app's origin, as https://app-fut-beta.vercel.app: not ${web}`)
}
if (token === '' && action !== 'health' && action !== 'page' && !offline) {
  stop('Set ADMIN_TOKEN to the token the server was started with')
}

/** A request to the operator's paths. Stops the script when the site cannot be reached. */
async function ask(method, path, init = {}) {
  try {
    return await fetch(`${site}/api/admin/${path}`, {
      method,
      ...init,
      headers: { authorization: `Bearer ${token}`, ...passage, ...init.headers },
    })
  } catch (error) {
    stop(`Could not reach ${site}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

/** Whether the last answer came through the web app (`x-web-commit`): then the site is its address. */
let passedByWeb = false

async function call(method, path, body) {
  const response = await ask(method, path, {
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  passedByWeb = response.headers.has('x-web-commit')
  const text = await response.text()
  let answer
  try {
    answer = JSON.parse(text)
  } catch {
    stop(`${String(response.status)} from ${path}: ${text.slice(0, 300)}`)
  }
  if (!response.ok) stop(`${String(response.status)} from ${path}: ${answer.error ?? text}`)
  return answer
}

/**
 * A claim link as people open it (C27.19). It works only on the web app's
 * address: its sign-in accepts no other, and the API's own address does not
 * serve the page. The API names it (`claimLink`, on `AUTH_URL`) and is
 * believed over `--web`. An API from before C27.19 (or one nobody signs in
 * to) answers only the path: then the web app's address is `--web`, or the
 * site itself when the answer came through the web app. Never the API's own
 * address, and no secret printed that cannot be opened as it is: `undefined`.
 */
function claimLinkOf(made) {
  if (typeof made.claimLink === 'string') {
    if (web !== '' && new URL(made.claimLink).origin !== web) {
      console.error(
        `The API names its web app ${new URL(made.claimLink).origin}: --web ${web} is not used.`,
      )
    }
    return made.claimLink
  }
  if (web !== '') return `${web}${made.signIn}`
  if (passedByWeb) return `${site}${made.signIn}`
  return undefined
}

/**
 * Prints a claim link, or says how to get one: `link <playerId> --web
 * <origin>`, which ends the link just made. What was written stays written.
 */
function printClaim(made, playerId, padding) {
  const link = claimLinkOf(made)
  if (link !== undefined) {
    console.log(`claim:${padding}${link}`)
    return true
  }
  console.error(
    `No claim link printed: ${site} is the API's own address and it does not name the web app's. For one: node scripts/backend.mjs link ${playerId}${options.has('rebind') ? ' --rebind' : ''} --web <the web app's address> (or APP_URL the web app's).`,
  )
  return false
}

/* ---- Reading the logs ---- */

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone

/** `20:10` (today), `2026-12-07 20:10[:ss]`, or anything ISO; local time unless it says otherwise. */
function parseTime(value, flag) {
  if (typeof value !== 'string') stop(`${flag} needs a time, e.g. 20:10 or "2026-12-07 20:10"`)
  const clock = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value)
  if (clock) {
    const at = new Date()
    at.setHours(Number(clock[1]), Number(clock[2]), Number(clock[3] ?? 0), 0)
    return at
  }
  const local = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value)
  if (local) {
    const [, y, mo, d, h, mi, s] = local
    return new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s ?? 0))
  }
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) stop(`${flag}: cannot read "${value}" as a time`)
  return parsed
}

function pad(number, width = 2) {
  return String(number).padStart(width, '0')
}

/** A stored time as this machine's local date and time. */
function localTime(iso) {
  const at = new Date(iso)
  return `${String(at.getFullYear())}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}:${pad(at.getMinutes())}:${pad(at.getSeconds())}`
}

function offsetLabel() {
  const minutes = -new Date().getTimezoneOffset()
  const sign = minutes < 0 ? '-' : '+'
  const whole = Math.abs(minutes)
  return `UTC${sign}${pad(Math.floor(whole / 60))}:${pad(whole % 60)}`
}

let peopleCache
async function people() {
  peopleCache ??= (await call('GET', 'people')).people
  return peopleCache
}

function fullName(person) {
  return [person.firstName, person.lastName].filter(Boolean).join(' ')
}

/** `--person`: a player id as is, or a name looked up among everyone. */
async function actorOf(value) {
  if (/^[0-9a-f-]{36}$/i.test(value)) return value
  const wanted = value.toLowerCase()
  const found = (await people()).filter((person) =>
    `${fullName(person)} ${person.nickname ?? ''}`.toLowerCase().includes(wanted),
  )
  if (found.length === 0) stop(`Nobody is called "${value}" (see: people)`)
  if (found.length > 1) {
    stop(
      `"${value}" could be:\n${found.map((person) => `  ${person.id}  ${fullName(person)}`).join('\n')}`,
    )
  }
  return found[0].id
}

/** The query string of a search, from the filters given. */
async function searchQuery() {
  const query = new URLSearchParams()
  if (options.has('around')) {
    const at = parseTime(options.get('around'), '--around')
    const minutes = Number(options.get('window') ?? 15)
    if (!Number.isFinite(minutes) || minutes <= 0) stop('--window is a number of minutes')
    query.set('from', new Date(at.getTime() - minutes * 60_000).toISOString())
    query.set('to', new Date(at.getTime() + minutes * 60_000).toISOString())
  }
  if (options.has('since'))
    query.set('from', parseTime(options.get('since'), '--since').toISOString())
  if (options.has('until'))
    query.set('to', parseTime(options.get('until'), '--until').toISOString())
  if (options.has('person')) query.set('actor', await actorOf(String(options.get('person'))))
  for (const [flag, param] of [
    ['name', 'name'],
    ['command', 'command'],
    ['request', 'request'],
    ['kind', 'kind'],
    ['limit', 'limit'],
  ]) {
    const value = options.get(flag)
    if (value !== undefined) query.set(param, String(value))
  }
  return query
}

/** A player id as a name, when there is one. */
async function who(actor) {
  if (actor === null || actor === undefined) return '-'
  const person = (await people()).find((candidate) => candidate.id === actor)
  return person ? fullName(person) : actor.slice(-8)
}

function code(requestId) {
  return requestId ? requestId.slice(0, 8) : '--------'
}

function column(text, width) {
  const value = String(text)
  return value.length >= width ? `${value.slice(0, width - 1)}~` : value.padEnd(width)
}

async function commandLine(entry) {
  return [
    localTime(entry.at),
    column(`#${String(entry.seq)}`, 6),
    column(entry.name, 26),
    column(await who(entry.actor), 18),
    /* How it came: web, operator, or the agent's client. Empty before package 5. */
    column(entry.channel === 'agent' ? `agent:${entry.client ?? '?'}` : (entry.channel ?? '-'), 30),
    column(entry.durationMs === null ? '-' : `${String(entry.durationMs)} ms`, 8),
    `req ${code(entry.requestId)}`,
    `cmd ${entry.commandId.slice(0, 8)}`,
  ].join('  ')
}

function vitals(detail) {
  const parts = []
  if (detail?.lcp !== null && detail?.lcp !== undefined)
    parts.push(`LCP ${String(Math.round(detail.lcp))} ms`)
  if (detail?.inp !== null && detail?.inp !== undefined)
    parts.push(`INP ${String(Math.round(detail.inp))} ms`)
  if (detail?.cls !== null && detail?.cls !== undefined) parts.push(`CLS ${detail.cls.toFixed(3)}`)
  return parts.join('  ') || 'no vitals'
}

async function eventLine(entry) {
  const head = [localTime(entry.at), column(entry.kind, 14)]
  if (entry.kind === 'client.vitals') {
    return [...head, column(entry.route ?? '-', 30), vitals(entry.detail)].join('  ')
  }
  if (entry.kind === 'client.error') {
    return [
      ...head,
      column(entry.code ?? '-', 10),
      column(entry.route ?? '-', 30),
      column(await who(entry.actor), 18),
      `build ${String(entry.detail?.commit ?? '?')}`,
      JSON.stringify(entry.message ?? ''),
    ].join('  ')
  }
  return [
    ...head,
    column(`${String(entry.status ?? '')} ${entry.code ?? ''}`, 18),
    column(entry.command ?? entry.route ?? '-', 26),
    column(await who(entry.actor), 18),
    `req ${code(entry.requestId)}`,
    JSON.stringify(entry.message ?? ''),
  ].join('  ')
}

function printHeader(count, what) {
  console.log(`${String(count)} ${what}, newest last; times in ${zone} (${offsetLabel()})`)
}

/** Everything about one entry, one field per line, for `find`. */
async function printWhole(title, entry) {
  console.log(`\n${title}`)
  for (const [key, value] of Object.entries(entry)) {
    if (value === null || value === undefined) continue
    if (key === 'at') {
      console.log(`  ${key.padEnd(12)} ${localTime(value)} (${value})`)
    } else if (key === 'actor') {
      console.log(`  ${key.padEnd(12)} ${await who(value)} (${value})`)
    } else if (typeof value === 'object') {
      const lines = JSON.stringify(value, null, 2).split('\n')
      console.log(`  ${key.padEnd(12)} ${lines.join('\n               ')}`)
    } else {
      console.log(`  ${key.padEnd(12)} ${String(value)}`)
    }
  }
}

/* ---- Export, import, replay ---- */

/** Thrown when the store was written to while it was being exported. */
class Moved extends Error {}

/** Every record of one part, page after page. Each page must be of the same moment. */
async function* partOf(part, seq) {
  let after
  for (;;) {
    const query = new URLSearchParams({ part, ...(after === undefined ? {} : { after }) })
    const page = await call('GET', `export?${query.toString()}`)
    if (seq !== undefined && page.seq !== seq) throw new Moved()
    yield* page.records
    if (page.next === null) return
    after = page.next
  }
}

/** Write the whole store to `write`, one record per line. Returns what was written. */
async function exportTo(write) {
  const [meta, ...upgrades] = (await call('GET', 'export?part=meta')).records
  const counts = { row: 0, command: 0, session: 0, account: 0, file: 0 }
  await write(meta)
  for (const upgrade of upgrades) await write(upgrade)
  for (const part of ['rows', 'commands', 'sessions', 'accounts']) {
    for await (const record of partOf(part, meta.seq)) {
      counts[record.type] += 1
      await write(record)
    }
  }
  for await (const record of partOf('files', meta.seq)) {
    const response = await ask('GET', `file?${new URLSearchParams({ id: record.id }).toString()}`)
    if (!response.ok) stop(`${String(response.status)} reading file ${record.id}`)
    const bytes = Buffer.from(await response.arrayBuffer())
    counts.file += 1
    await write({ ...record, size: bytes.byteLength, bytes: bytes.toString('base64') })
  }
  /* An upload or a command during the files: the rows may name a file that is not here. */
  const [end] = (await call('GET', 'export?part=meta')).records
  if (end.seq !== meta.seq) throw new Moved()
  return { seq: meta.seq, ...counts }
}

async function exportAction() {
  const out = options.get('out')
  for (let attempt = 1; ; attempt += 1) {
    const stream = typeof out === 'string' ? createWriteStream(out) : process.stdout
    const erasures = []
    async function write(record) {
      const erasure = erasureOf(record)
      if (erasure !== null) erasures.push(erasure)
      if (!stream.write(`${JSON.stringify(record)}\n`)) {
        await new Promise((resume) => stream.once('drain', resume))
      }
    }
    try {
      const done = await exportTo(write)
      if (stream !== process.stdout) await new Promise((closed) => stream.end(closed))
      /*
       * Beside the export, the erasures and forgets in it: a file from before
       * them, imported, gets them applied again (`import --erasures`).
       */
      if (typeof out === 'string') {
        writeFileSync(
          `${out}.erasures.ndjson`,
          erasures.map((erasure) => `${JSON.stringify(erasure)}\n`).join(''),
        )
        console.error(
          `${String(erasures.length)} erasures and forgets listed in ${out}.erasures.ndjson.`,
        )
      }
      console.error(
        `Exported at seq ${String(done.seq)}: ${String(done.row)} rows, ${String(done.command)} commands, ${String(done.session)} sessions, ${String(done.account)} accounts, ${String(done.file)} files.`,
      )
      return
    } catch (error) {
      if (!(error instanceof Moved)) throw error
      if (stream === process.stdout || attempt === 3) {
        stop('The store was written to during the export. Run it again (with --out it retries).')
      }
      await new Promise((closed) => stream.end(closed))
    }
  }
}

/**
 * An erasure or forget as an export's record shows it: the companion list's
 * own line, or its command in the log (so any later export serves as a list).
 * Ids and times only.
 */
function erasureOf(record) {
  if (record.type === 'erasure') return record
  if (record.type !== 'command') return null
  if (record.name === 'erasePerson' && record.actor !== null) {
    const { input } = JSON.parse(record.body)
    return {
      type: 'erasure',
      kind: 'erased',
      personId: record.actor,
      erasureId: input.erasureId,
      ...(input.accountId === undefined ? {} : { accountId: input.accountId }),
      at: record.at,
    }
  }
  if (record.name === 'forgetPlayer' && record.actor !== null) {
    const { input } = JSON.parse(record.body)
    return {
      type: 'erasure',
      kind: 'forgotten',
      playerId: input.playerId,
      groupId: input.groupId,
      by: record.actor,
      at: record.at,
    }
  }
  return null
}

/** The records of an export file, one per line. */
async function* recordsOf(file) {
  const lines = createInterface({ input: createReadStream(file), crlfDelay: Infinity })
  for await (const line of lines) {
    if (line.trim() !== '') yield JSON.parse(line)
  }
}

/**
 * What the simulated checks wrote, counted in an export file as `GET
 * simulated` counts it in the store (`apps/api/src/simulated.ts`): for the
 * day the release that refuses them ships, whose row upgrade clears the
 * identity flags, and on a build that does not have that path yet. An export
 * of any release: a verified identity is a Person's from P2 (a Player's own
 * `account` before, gone from P3d), and an organizer is a member Player's
 * standing from P2 (a membership row before).
 */
async function simulatedInFile(file) {
  const rows = { players: [], people: [], ledger: [], groups: [], memberships: [] }
  for await (const record of recordsOf(file)) {
    if (record.type === 'row' && record.resource in rows) {
      rows[record.resource].push(JSON.parse(record.data))
    }
  }
  const names = new Map(rows.players.map((player) => [player.id, player]))
  function nameOf(id) {
    const player = names.get(id)
    return player === undefined ? id : (player.nickname ?? fullName(player))
  }
  const groups = new Map(rows.groups.map((group) => [group.id, group.name]))
  const superseded = new Set()
  for (const entry of rows.ledger) {
    if (entry.kind === 'reversal') superseded.add(entry.reversesId)
    if ((entry.kind === 'expense' || entry.kind === 'payment') && entry.replacesId !== undefined) {
      superseded.add(entry.replacesId)
    }
  }
  return {
    identity: [
      ...rows.players
        .filter((player) => player.account?.kind === 'claimed' && player.account.identityVerified)
        .map((player) => ({ playerId: player.id, name: nameOf(player.id) })),
      ...rows.people
        .filter((person) => person.identityVerified === true)
        .map((person) => ({
          playerId: person.id,
          name: names.has(person.id) ? nameOf(person.id) : fullName(person),
        })),
    ],
    payments: rows.ledger
      .filter(
        (entry) =>
          entry.kind === 'payment' &&
          entry.to === 'pot' &&
          entry.method === 'pix' &&
          entry.from === entry.recordedBy,
      )
      .map((entry) => ({
        entryId: entry.id,
        groupId: entry.groupId,
        group: groups.get(entry.groupId) ?? entry.groupId,
        payerId: entry.from,
        payer: nameOf(entry.from),
        amount: entry.amount,
        at: entry.at,
        settles: entry.settles ?? null,
        payerIsOrganizer:
          rows.memberships.some(
            (row) =>
              row.groupId === entry.groupId && row.playerId === entry.from && row.role === 'admin',
          ) ||
          rows.players.some(
            (row) =>
              row.id === entry.from &&
              row.groupId === entry.groupId &&
              row.standing?.kind === 'member' &&
              row.standing.role === 'admin',
          ),
        superseded: superseded.has(entry.id),
      })),
  }
}

/** About this much JSON per request: well under what one function call may receive. */
const batchBytes = 1_000_000

async function importAction(file) {
  if (options.get('abandon') === true) {
    await call('POST', 'import', { part: 'abandon' })
    console.log('The import was abandoned: the store is empty again and takes writes.')
    return
  }
  if (file === undefined) stop('import needs the file an export wrote')
  /* The export's own identity: the same file run again resumes, another one is refused. */
  let name
  let meta
  const upgrades = []
  const batch = { part: undefined, records: [], bytes: 0 }
  const counts = { rows: 0, commands: 0, sessions: 0, accounts: 0, files: 0 }
  async function flush() {
    if (batch.records.length === 0) return
    await call('POST', 'import', { part: batch.part, import: name, records: batch.records })
    counts[batch.part] += batch.records.length
    batch.records = []
    batch.bytes = 0
  }
  async function add(part, record, size) {
    if (batch.part !== part || batch.bytes + size > batchBytes || batch.records.length >= 500) {
      await flush()
    }
    batch.part = part
    batch.records.push(record)
    batch.bytes += size
  }
  for await (const { type, ...record } of recordsOf(file)) {
    if (type === 'meta') {
      meta = { format: record.format, seq: record.seq, shape: record.shape }
      name = `${String(record.epoch)}:${String(record.seq)}:${String(record.at)}`
      await call('POST', 'import', { part: 'begin', import: name, meta })
    } else if (meta === undefined) {
      stop('The file does not start with an export header: is it an export?')
    } else if (type === 'upgrade') {
      upgrades.push(record)
    } else if (type === 'row') {
      await add('rows', record, record.data.length)
    } else if (type === 'command') {
      await add('commands', record, record.body.length + record.minted.length)
    } else if (type === 'session') {
      await add('sessions', record, 200)
    } else if (type === 'account') {
      await add('accounts', record, 400 + 200 * record.providers.length)
    } else if (type === 'file') {
      await flush()
      const response = await ask(
        'POST',
        `file?${new URLSearchParams({ id: record.id, import: name }).toString()}`,
        {
          headers: { 'content-type': record.contentType },
          body: Buffer.from(record.bytes, 'base64'),
        },
      )
      if (!response.ok) {
        stop(`${String(response.status)} storing file ${record.id}: ${await response.text()}`)
      }
      counts.files += 1
    }
  }
  if (meta === undefined) stop('The file is empty')
  await flush()
  await call('POST', 'import', { part: 'finish', import: name, meta, upgrades })
  console.log(
    `Imported up to seq ${String(meta.seq)}: ${String(counts.rows)} rows, ${String(counts.commands)} commands, ${String(counts.sessions)} sessions, ${String(counts.accounts)} accounts, ${String(counts.files)} files.`,
  )
  await reapplyAfterImport()
}

/**
 * Erasures outlive an old export (C27.14 P6): every erasure and forget on the
 * newest list (`--erasures`: a later export, or the list beside it) is applied
 * again; each is safe to repeat, so the whole list is sent.
 */
async function reapplyAfterImport() {
  const list = options.get('erasures')
  if (typeof list !== 'string') {
    console.log(
      'No --erasures list: if a later export exists, run `erasures reapply <its .erasures.ndjson or the export>` now, or someone erased after this file comes back.',
    )
    return
  }
  await reapplyFrom(list)
}

async function reapplyFrom(file) {
  const listed = []
  for await (const record of recordsOf(file)) {
    const erasure = erasureOf(record)
    if (erasure !== null) {
      /* The list's own lines say their type; the server takes the entry alone. */
      listed.push(Object.fromEntries(Object.entries(erasure).filter(([key]) => key !== 'type')))
    }
  }
  if (listed.length === 0) {
    console.log('Erasures and forgets: none on the list.')
    return
  }
  const done = await call('POST', 'erasures/reapply', { listed })
  console.log(
    `Erasures and forgets: ${String(done.applied.length)} applied again, ${String(done.already.length)} already here, ${String(done.absent.length)} not in this store, ${String(done.failed.length)} failed.`,
  )
  for (const failed of done.failed) console.log(`failed  ${failed.id}: ${failed.reason}`)
  if (done.failed.length > 0) process.exit(1)
}

async function replayAction(file) {
  if (file === undefined) stop('replay needs an export of the store as it was before the restore')
  const after = Number(options.get('after'))
  if (!Number.isSafeInteger(after)) {
    stop('replay needs --after <seq>: the head of the restored store (see: health)')
  }
  const skip = new Set(
    String(options.get('skip') ?? '')
      .split(',')
      .filter((part) => part !== '')
      .map(Number),
  )
  let sent = 0
  /* The epoch of the store the export was taken from: the timeline that was lost. */
  let lostEpoch
  for await (const record of recordsOf(file)) {
    if (record.type === 'meta') {
      lostEpoch = record.epoch
      if (options.get('dry') !== true) {
        const health = await fetch(`${site}/api/health`, { headers: passage }).then(
          (response) => response.json(),
          () => undefined,
        )
        if (health?.epoch === lostEpoch) {
          stop(
            'This store still has the epoch of the export: it was restored and the epoch was not changed.\nRun "epoch" first, before anything is sent again; warm servers and open pages cannot tell the restored store from the lost one until then.',
          )
        }
      }
      continue
    }
    if (record.type !== 'command' || record.seq <= after) continue
    if (typeof lostEpoch !== 'string') stop('The file does not start with an export header')
    const label = `#${String(record.seq)} ${record.name} (${record.at})`
    if (skip.has(record.seq)) {
      console.log(`skipped   ${label}`)
      continue
    }
    if (options.get('dry') === true) {
      console.log(`would send ${label}`)
      continue
    }
    const response = await ask('POST', 'replay', {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        commandId: record.commandId,
        name: record.name,
        actor: record.actor,
        at: record.at,
        body: record.body,
        minted: record.minted,
        channel: record.channel ?? null,
        client: record.client ?? null,
        lostEpoch,
      }),
    })
    const answer = await response.json().catch(() => ({}))
    if (!response.ok) {
      /* Nothing of it was stored. Everything after it may build on it: nothing more is sent. */
      stop(
        `failed    ${label}: ${String(response.status)} ${String(answer.code ?? '')} ${String(answer.error ?? '')}\nIt stored nothing, and nothing after it was sent. ${String(sent)} commands were sent before it.`,
      )
    }
    if (answer.status !== 204) {
      /* Everything after it may build on it: nothing more is sent. */
      stop(
        `refused   ${label}: ${String(answer.status)} ${JSON.stringify(answer.refusal ?? {})}\nNothing after it was sent. Fix or --skip ${String(record.seq)}, then run again: what was applied is not applied twice.`,
      )
    }
    console.log(
      answer.applied ? `applied   ${label} -> #${String(answer.seq)}` : `unchanged ${label}`,
    )
    sent += 1
  }
  console.log(
    options.get('dry') === true
      ? 'Nothing was sent.'
      : `${String(sent)} commands sent. Finish with: epoch (once more, so open pages read everything again)`,
  )
}

/* ---- Actions ---- */

/** Why a release gate finds the web app's forward not believed, by what `/api/health` says. */
const forwardProblems = {
  refused:
    "the API refuses the web app's FORWARD_SECRET (forward is refused): it differs between the two projects or is not set on the API",
  noAddress:
    "the API believes the web app's secret but got no visitor address with it (forward is noAddress): the web app's getRequestIP() found none",
  direct:
    'the web app sent no forward secret (forward is direct): FORWARD_SECRET is unset on the web project or under 32 characters (its log says forward.secretRefused)',
}

if (action === 'health') {
  let response
  try {
    /* A query of its own: an answer the CDN kept for someone else would say nothing of now. */
    const fresh = new URLSearchParams({ fresh: randomUUID() })
    response = await fetch(`${site}/api/health?${fresh}`, { headers: passage })
  } catch (error) {
    stop(`Could not reach ${site}: ${error instanceof Error ? error.message : String(error)}`)
  }
  const text = await response.text()
  console.log(`${String(response.status)} ${text}`)
  if (!response.ok) process.exitCode = 1
  const expected = options.get('expect')
  let said
  if (typeof expected === 'string') {
    try {
      said = JSON.parse(text)
    } catch {
      stop('The answer is not the health report: is the deployment behind a login?')
    }
  }
  if (typeof expected === 'string') {
    /* Only the first of two hops: a build from before the release's own new migrations. */
    const allowed = new Set(
      String(options.get('allow-ahead') ?? '')
        .split(',')
        .filter((name) => name !== ''),
    )
    const unknown = Array.isArray(said.migrations?.unknown) ? said.migrations.unknown : []
    const aheadAllowed =
      expected === 'current' &&
      said.status === 'ahead' &&
      allowed.size > 0 &&
      unknown.length > 0 &&
      unknown.every((name) => allowed.has(name))
    const wanted = String(options.get('commit') ?? '')
    /* Asked through the web app's address: the web build that passed it on says its commit. */
    const web = String(options.get('web-commit') ?? '')
    const passedBy = response.headers.get('x-web-commit') ?? ''
    const problems = [
      web === '' || (passedBy !== '' && web.startsWith(passedBy))
        ? ''
        : `the web app is build ${passedBy || 'unknown'}, not ${web}`,
      /* Without it every visitor shares one rate-limit count (apps/api/src/caller.ts). */
      web === '' || said.forward === 'vouched'
        ? ''
        : (forwardProblems[said.forward] ?? `forward is ${String(said.forward)}, not vouched`),
      said.status === expected || aheadAllowed
        ? ''
        : `status is ${String(said.status)}, not ${expected}`,
      /* The server reports twelve characters of the commit. */
      wanted === '' || (Boolean(said.commit) && wanted.startsWith(String(said.commit)))
        ? ''
        : `it is build ${String(said.commit)}, not ${wanted}`,
      (said.upgrades?.pending ?? []).length === 0
        ? ''
        : `row upgrades pending: ${said.upgrades.pending.join(', ')}`,
      said.rows?.writable === true ? '' : 'the build refuses writes (rows.writable is not true)',
    ].filter((problem) => problem !== '')
    if (problems.length > 0) stop(`Not a finished release: ${problems.join('; ')}`)
  }
} else if (action === 'page') {
  /*
   * Health proves the API and the forward, not that the web app draws a page:
   * a build that renders nothing, or whose scripts are missing, passes it.
   * What is asserted is kept small on purpose, since a failure here after a
   * promotion rolls the release back.
   */
  const marker = String(options.get('marker') ?? '')
  const address = new URL(String(options.get('path') ?? '/'), `${site}/`)
  if (address.origin !== new URL(`${site}/`).origin) stop('--path names a path on the site, as /')
  /* A query of its own, as for health: no answer the CDN kept for someone else. */
  address.searchParams.set('fresh', randomUUID())
  /** One request, never following a redirect: a login in front of the page is a failure. */
  async function load(url) {
    try {
      return await fetch(url, { headers: passage, redirect: 'manual' })
    } catch (error) {
      stop(
        `Could not reach ${url.origin}: ${error instanceof Error ? error.message : String(error)}`,
      )
    }
  }
  const response = await load(address)
  const html = await response.text()
  const type = response.headers.get('content-type') ?? ''
  const problems = []
  if (response.status !== 200) {
    const to = response.headers.get('location')
    problems.push(`it answered ${String(response.status)}${to === null ? '' : ` (to ${to})`}`)
  }
  if (!type.includes('text/html')) problems.push(`it is ${type || 'of no content type'}, not HTML`)
  if (marker !== '' && !html.includes(marker)) problems.push(`it does not contain ${marker}`)
  /* Its own scripts and styles: a page whose code does not load is blank or dead in a browser. */
  const own = new Set()
  for (const [tag, name] of html.matchAll(/<(script|link)\b[^>]*>/gi)) {
    const script = name.toLowerCase() === 'script'
    if (!script && !/\brel="(?:stylesheet|modulepreload)"/i.test(tag)) continue
    const reference = (script ? /\bsrc="([^"]+)"/i : /\bhref="([^"]+)"/i).exec(tag)?.[1]
    if (reference === undefined) continue
    const asset = new URL(reference.replaceAll('&amp;', '&'), address)
    if (asset.origin === address.origin) own.add(asset.href)
  }
  if (response.status === 200 && own.size === 0) {
    problems.push('it names no script or style of its own')
  }
  for (const asset of [...own].slice(0, 40)) {
    const answer = await load(new URL(asset))
    await answer.arrayBuffer()
    if (answer.status !== 200) {
      problems.push(`${new URL(asset).pathname} answered ${String(answer.status)}`)
    }
  }
  if (problems.length > 0)
    stop(`The page ${address.pathname} is not served: ${problems.join('; ')}`)
  console.log(
    `200 ${address.pathname}: HTML${marker === '' ? '' : ' with the marker'}, ${String(own.size)} scripts and styles of its own, each 200`,
  )
} else if (action === 'setup') {
  await call('POST', 'setup')
  console.log('The store is ready.')
} else if (action === 'seed') {
  const made = await call('POST', 'seed')
  console.log(`${String(made.rows)} rows of sample data.`)
  console.log(`organizer: ${made.playerId}`)
  printClaim(made, made.playerId, '     ')
} else if (action === 'upgrades') {
  const { known, pending } = await call('GET', 'upgrades')
  console.log(`${String(known.length)} known, ${String(pending.length)} pending`)
  for (const name of pending) console.log(`pending  ${name}`)
  if (pending.length > 0) console.log('Run them with: node scripts/migrate.mjs upgrade')
} else if (action === 'erasures' && rest[0] === undefined) {
  const listed = await call('GET', 'erasures')
  if (asJson) console.log(JSON.stringify(listed, null, 2))
  else {
    for (const w of listed.waiting) console.log(`waiting  ${w.personId}  due ${w.dueAt}`)
    for (const e of listed.erased) {
      console.log(`erased   ${e.personId}  ${e.at}${e.accountLeft ? '  account still there' : ''}`)
    }
    for (const f of listed.forgotten) console.log(`forgot   player ${f.playerId}  ${f.at}`)
    console.log(
      `${String(listed.waiting.length)} waiting, ${String(listed.erased.length)} erased and ${String(listed.forgotten.length)} forgotten in the last 40 days.`,
    )
  }
} else if (action === 'erase' || action === 'forget' || action === 'organizer') {
  const reason = options.get('reason')
  if (typeof reason !== 'string' || reason.trim() === '') {
    stop(
      `${action} needs --reason "<what kind of request, checked how>" (no names, emails or proof)`,
    )
  }
  let answer
  if (action === 'erase') {
    const [personId] = rest
    if (personId === undefined) stop('erase <personId> --reason "..." [--leave-groups]')
    answer = await call('POST', 'erasures/now', {
      personId,
      reason,
      leaveGroups: options.get('leave-groups') === true,
    })
  } else if (action === 'forget') {
    const [playerId] = rest
    const as = options.get('as')
    if (playerId === undefined || typeof as !== 'string') {
      stop('forget <playerId> --as <personId of an organizer of its group> --reason "..."')
    }
    answer = await call('POST', 'erasures/forget', { playerId, as, reason })
  } else {
    const [groupId, playerId] = rest
    if (groupId === undefined || playerId === undefined) {
      stop('organizer <groupId> <playerId> --reason "..."')
    }
    answer = await call('POST', 'erasures/organizer', { groupId, playerId, reason })
  }
  console.log(JSON.stringify(answer, null, 2))
} else if (action === 'restore') {
  /* The id each restore takes (`operatorCommands`, contract.ts). */
  const idOf = {
    restoreSession: 'sessionId',
    restoreCompetition: 'competitionId',
    restoreGroup: 'groupId',
    restoreVenue: 'venueId',
    restoreMember: 'membershipId',
    restoreVenueMedia: 'mediaId',
    restoreMediaNote: 'noteId',
  }
  const [command, id] = rest
  const as = options.get('as')
  const key = command === undefined ? undefined : idOf[command]
  if (key === undefined || id === undefined || typeof as !== 'string') {
    stop(`restore <${Object.keys(idOf).join('|')}> <id> --as <personId>`)
  }
  console.log(
    JSON.stringify(await call('POST', 'restore', { command, input: { [key]: id }, as }), null, 2),
  )
} else if (action === 'erasures' && rest[0] === 'reapply') {
  if (rest[1] === undefined) stop('erasures reapply <an export, or the list beside one>')
  await reapplyFrom(rest[1])
} else if (action === 'erasures') {
  const [step] = rest
  if (step !== 'run') stop('erasures [run [--through command|rows|log|files|sign-in|account]]')
  const through = options.get('through')
  const run = await call('POST', 'erasures/run', through === undefined ? {} : { through })
  if (asJson) console.log(JSON.stringify(run, null, 2))
  else {
    console.log(
      `${String(run.erased.length)} erased, ${String(run.finished.length)} finished, ${String(run.held.length)} held, ${String(run.failed.length)} failed; ${String(run.forgotten.length)} forgotten players finished, ${String(run.forgetFailed.length)} failed.`,
    )
    for (const held of run.held) console.log(`held    ${held.personId}  ${held.reason}`)
    for (const failed of run.failed) {
      console.log(`failed  ${failed.personId}  ${failed.step}: ${failed.error}`)
    }
    for (const failed of run.forgetFailed) {
      console.log(`failed  player ${failed.playerId}: ${failed.error}`)
    }
  }
  /* Something to look at: the scheduled run goes red. */
  if (run.held.length > 0 || run.failed.length > 0 || run.forgetFailed.length > 0) process.exit(1)
} else if (action === 'prune') {
  const pruned = await call('POST', 'subjects/prune')
  console.log(
    `${String(pruned.removed)} log rows dropped; "since" reaches back to ${String(pruned.floor)}.`,
  )
} else if (action === 'shadow') {
  const days = options.get('days') ?? '7'
  const report = await call('GET', `shadow?${new URLSearchParams({ days })}`)
  if (asJson) console.log(JSON.stringify(report, null, 2))
  else {
    for (const entry of report.commands) {
      const kinds = Object.entries(entry.kinds).map(([kind, n]) => `${kind} ${String(n)}`)
      console.log(
        `${entry.command.padEnd(32)} seen ${String(entry.seen).padStart(6)}  applied ${String(entry.ended.applied).padStart(6)}  same ${String(entry.same).padStart(6)}${kinds.length > 0 ? `  ${kinds.join(', ')}` : ''}`,
      )
    }
    console.log(
      `Money and trust not applied in ${String(report.days)} days: ${report.moneyAndTrustNotApplied.length === 0 ? 'none' : report.moneyAndTrustNotApplied.join(', ')}`,
    )
    console.log(
      report.clean
        ? 'Clean: no difference that counts, every money and trust command applied.'
        : 'Not clean yet.',
    )
  }
} else if (action === 'epoch') {
  const changed = await call('POST', 'epoch')
  console.log(`New epoch ${changed.epoch} at seq ${String(changed.seq)}.`)
} else if (action === 'store') {
  const state = await call('GET', 'store')
  if (asJson) console.log(JSON.stringify(state, null, 2))
  else {
    console.log(`engine      ${state.engine}`)
    console.log(`seq         ${String(state.seq)}`)
    console.log(
      `typed seq   ${String(state.typedSeq)}${state.behind > 0 ? ` (${String(state.behind)} behind)` : ''}`,
    )
    console.log(
      `store_rows  ${state.rowsCurrent ? 'kept current (move --back is possible)' : 'no longer kept'}`,
    )
  }
} else if (action === 'verify') {
  const answer = await call('GET', 'store/verify')
  if (asJson) console.log(JSON.stringify(answer, null, 2))
  else if (answer.compared === false) {
    /* First and last, so no part of the output read alone looks like a comparison. */
    const behind = `NOT COMPARED: the typed tables are ${String(answer.unsynced)} changes behind store_rows (seq ${String(answer.seq)}, typed seq ${String(answer.typedSeq)}).`
    console.log(behind)
    console.log(
      answer.engine === 'typed'
        ? 'They catch up at the next sync: run `backend.mjs health`, then verify again.'
        : 'store_rows serves: `move` fills the typed tables and compares them itself.',
    )
    console.log(behind)
  } else {
    console.log(
      `engine ${answer.engine} at seq ${String(answer.seq)}, typed seq ${String(answer.typedSeq)}`,
    )
    console.log(`store_rows   ${answer.rows.digest}`)
    console.log(`typed tables ${answer.typed.digest}`)
    for (const name of answer.differ) {
      console.log(
        `differs  ${name}: ${String(answer.rows.counts[name] ?? 0)} in store_rows, ${String(answer.typed.counts[name] ?? 0)} typed`,
      )
    }
    if (answer.scopes.count > 0) {
      console.log(
        `scopes   ${String(answer.scopes.count)} rows stored under another scope than their body gives:`,
      )
      for (const line of answer.scopes.first) console.log(`  ${line}`)
    }
    console.log(answer.same ? 'The same.' : 'NOT the same.')
  }
  if (!answer.same) process.exitCode = 1
} else if (action === 'files') {
  /* Postgres's files to the file store (docs/operations.md, "Files in S3"). */
  const step = rest[0] ?? 'copy'
  if (step !== 'copy' && step !== 'prune') stop('files copy | files prune, with --apply to do it')
  const apply = options.get('apply') === true
  const counts = new Map()
  let after = ''
  for (;;) {
    const query = new URLSearchParams({
      after,
      ...(apply ? { apply: '1' } : {}),
      ...(step === 'prune' ? { prune: '1' } : {}),
    })
    const answer = await call('POST', `files/move?${query.toString()}`)
    for (const file of answer.files) {
      counts.set(file.outcome, (counts.get(file.outcome) ?? 0) + 1)
      if (asJson) console.log(JSON.stringify(file))
      else console.log(`${file.id}  ${String(file.size).padStart(10)}  ${file.outcome}`)
    }
    if (answer.next === null) break
    after = answer.next
  }
  for (const [outcome, count] of counts) console.log(`${String(count).padStart(6)}  ${outcome}`)
  if (!apply) console.log('Nothing was changed: run again with --apply to do it.')
} else if (action === 'move') {
  if (options.get('back') === true) {
    const rolledBack = options.get('web-rolled-back') === true
    const answer = await call('POST', `store/back${rolledBack ? '?webRolledBack=1' : ''}`)
    if (answer.moved) console.log('Served from store_rows again.')
    else if (answer.reason === 'already') console.log('Already served from store_rows.')
    else if (answer.reason === 'webReading')
      stop(
        `A page read by subject at ${String(answer.lastRead)}: that web build cannot read store_rows. ` +
          'Roll the web back to the build before it first, then run again with --web-rolled-back.',
      )
    else stop('store_rows is no longer kept current: there is no going back in this release.')
  } else {
    const answer = await call('POST', 'store/move')
    if (answer.moved) {
      console.log(
        `Moved at seq ${String(answer.seq)}: ${String(answer.rows)} rows, digest ${answer.digest}.`,
      )
    } else if (answer.reason === 'already') {
      console.log('Already served from the typed tables.')
    } else if (answer.reason === 'mismatch') {
      console.error(
        `The copy did not match; nothing changed.\nstore_rows   ${answer.rows.digest}\ntyped tables ${answer.typed.digest}`,
      )
      for (const name of Object.keys({ ...answer.rows.counts, ...answer.typed.counts }).sort()) {
        if (answer.rows.counts[name] !== answer.typed.counts[name]) {
          console.error(
            `differs  ${name}: ${String(answer.rows.counts[name] ?? 0)} / ${String(answer.typed.counts[name] ?? 0)}`,
          )
        }
      }
      process.exitCode = 1
    } else if (answer.reason === 'failed') {
      console.error(
        `The database refused the copy; nothing changed.\n${answer.failure.code}  ${answer.failure.message}`,
      )
      process.exitCode = 1
    } else stop(`Not moved: ${answer.reason} (an import is loading, or the store is not set up).`)
  }
} else if (action === 'simulated') {
  const answer = offline
    ? await simulatedInFile(options.get('file'))
    : await call('GET', 'simulated')
  if (asJson) console.log(JSON.stringify(answer, null, 2))
  else {
    console.log(`Identity marked verified: ${String(answer.identity.length)}`)
    for (const person of answer.identity) console.log(`  ${person.playerId}  ${person.name}`)
    const open = answer.payments.filter((payment) => !payment.superseded)
    console.log(
      `Pix to the pot recorded by its own payer: ${String(answer.payments.length)} (${String(open.length)} still counting)`,
    )
    for (const payment of answer.payments) {
      const reais = (payment.amount / 100).toFixed(2)
      const notes = [
        payment.superseded ? 'already reversed or replaced' : '',
        payment.payerIsOrganizer ? 'payer is an organizer' : '',
        payment.settles === null ? '' : `settles ${payment.settles}`,
      ].filter((note) => note !== '')
      console.log(
        `  ${payment.entryId}  ${localTime(payment.at)}  R$ ${reais}  ${payment.payer} -> ${payment.group}${notes.length > 0 ? `  (${notes.join('; ')})` : ''}`,
      )
    }
  }
} else if (action === 'reverse-pix') {
  const [entryId] = rest
  const as = options.get('as')
  if (entryId === undefined || typeof as !== 'string') {
    stop('reverse-pix needs an entry id (see: simulated) and --as <playerId of an organizer>')
  }
  const apply = options.get('apply') === true
  const answer = await call('POST', 'simulated/reverse', { entryId, as, dry: !apply })
  const what = `R$ ${(answer.amount / 100).toFixed(2)} from ${answer.payer} in ${answer.group}, recorded as ${answer.as}`
  if (!apply) console.log(`Would reverse ${answer.entryId}: ${what}. Run again with --apply.`)
  else if (answer.done)
    console.log(`Reversed ${answer.entryId} with ${answer.reversalId}: ${what}.`)
  else stop(`Refused (${String(answer.status)}): ${JSON.stringify(answer.refusal)}`)
} else if (action === 'import') {
  await importAction(rest[0])
} else if (action === 'replay') {
  await replayAction(rest[0])
} else if (action === 'person') {
  const [firstName, ...last] = rest
  if (firstName === undefined) stop('person needs a first name')
  const lastName = last.join(' ')
  const made = await call('POST', 'people', {
    firstName,
    ...(lastName === '' ? {} : { lastName }),
  })
  console.log(`playerId: ${made.playerId}`)
  printClaim(made, made.playerId, '    ')
} else if (action === 'people') {
  const list = await people()
  for (const person of list) {
    console.log(
      `${person.id}  ${fullName(person)}${person.nickname ? ` (${person.nickname})` : ''}`,
    )
  }
  if (list.length === 0) console.log('Nobody yet.')
} else if (action === 'link') {
  const [playerId] = rest
  if (playerId === undefined) stop('link needs a player id (see: people)')
  const made = await call('POST', 'links', { playerId, rebind: options.has('rebind') })
  /* The one command here for a link: without one it has failed. */
  if (!printClaim(made, playerId, '    ')) process.exit(1)
} else if (action === 'export') {
  await exportAction()
} else if (action === 'commands') {
  const { commands } = await call('GET', `commands?${(await searchQuery()).toString()}`)
  if (asJson) {
    console.log(JSON.stringify(commands, null, 2))
  } else {
    printHeader(commands.length, 'applied commands')
    for (const entry of commands) console.log(await commandLine(entry))
  }
} else if (action === 'events') {
  const { events } = await call('GET', `events?${(await searchQuery()).toString()}`)
  if (asJson) {
    console.log(JSON.stringify(events, null, 2))
  } else {
    printHeader(events.length, 'events')
    for (const entry of events) console.log(await eventLine(entry))
  }
} else if (action === 'find') {
  const [wanted] = rest
  if (wanted === undefined) stop('find needs the code from the notice, or a request id')
  const query = new URLSearchParams({ request: wanted, limit: '20' })
  const [{ events }, { commands }] = await Promise.all([
    call('GET', `events?${query.toString()}`),
    call('GET', `commands?${query.toString()}`),
  ])
  /* A command refused or applied under the same command id: its other tries, if any. */
  const commandIds = [
    ...new Set([...events, ...commands].map((entry) => entry.commandId).filter(Boolean)),
  ]
  const related = await Promise.all(
    commandIds.map(async (commandId) => {
      const byId = new URLSearchParams({ command: commandId, limit: '20' })
      const [more, applied] = await Promise.all([
        call('GET', `events?${byId.toString()}`),
        call('GET', `commands?${byId.toString()}`),
      ])
      return { commandId, events: more.events, commands: applied.commands }
    }),
  )
  if (asJson) {
    console.log(JSON.stringify({ events, commands, related }, null, 2))
  } else if (events.length === 0 && commands.length === 0) {
    console.log(
      `Nothing kept for "${wanted}". Reads and successful requests other than commands are only in the stdout logs (docs/operations.md).`,
    )
  } else {
    console.log(`Times in ${zone} (${offsetLabel()}).`)
    for (const entry of events) await printWhole(`Event (${entry.kind})`, entry)
    for (const entry of commands) await printWhole('Applied command', entry)
    for (const group of related) {
      const others = [
        ...group.events.filter((entry) => !events.some((seen) => seen.id === entry.id)),
        ...group.commands.filter((entry) => !commands.some((seen) => seen.seq === entry.seq)),
      ]
      if (others.length === 0) continue
      console.log(`\nOther requests with command id ${group.commandId}:`)
      for (const entry of others) {
        console.log(`  ${'seq' in entry ? await commandLine(entry) : await eventLine(entry)}`)
      }
    }
  }
} else {
  stop(usage)
}
