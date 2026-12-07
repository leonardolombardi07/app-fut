#!/usr/bin/env node
/*
 * The operator's commands for the real API, over `/api/admin/*`.
 *
 *   node scripts/backend.mjs setup                    create the tables (safe to repeat)
 *   node scripts/backend.mjs person <first> [last]    add a person; prints their sign-in link
 *   node scripts/backend.mjs people                   list everyone
 *   node scripts/backend.mjs link <playerId>          a new sign-in link for someone
 *   node scripts/backend.mjs export                   every row and the command log, as JSON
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
 * --kind <refused|error|client|client.error|client.vitals> (events), --limit <n, default 50>,
 * --json. A time is `20:10` (today), `2026-12-07 20:10` or ISO, read in this machine's time zone.
 *
 * The site comes from `--url <origin>` or `APP_URL`; the token from
 * `ADMIN_TOKEN`, never from an argument, so it stays out of the shell's history.
 */

import { URLSearchParams } from 'node:url'

const args = process.argv.slice(2)
const options = new Map()
const positional = []
const switches = new Set(['json'])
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
const token = process.env.ADMIN_TOKEN ?? ''
const [action, ...rest] = positional
const asJson = options.get('json') === true

function stop(message) {
  console.error(message)
  process.exit(1)
}

const usage = `Usage: node scripts/backend.mjs [--url <origin>] <action>
  setup | person <first> [last] | people | link <playerId> | export
  find <code> | commands [filters] | events [filters]
Filters: --around <time> [--window <min>] | --since <time> --until <time>, --person <name|id>,
  --name <command>, --command <commandId>, --request <code>, --kind <kind>, --limit <n>, --json`

if (action === undefined) stop(usage)
if (site === '') stop('Name the site with --url or APP_URL, e.g. --url http://localhost:3100')
if (token === '') stop('Set ADMIN_TOKEN to the token the server was started with')

async function call(method, path, body) {
  let response
  try {
    response = await fetch(`${site}/api/admin/${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (error) {
    stop(`Could not reach ${site}: ${error instanceof Error ? error.message : String(error)}`)
  }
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

/** The server answers with a path: it cannot know the origin it is reached by. */
function signInUrl(path) {
  return `${site}${path}`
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
  return person ? fullName(person) : actor.slice(0, 8)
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

/* ---- Actions ---- */

if (action === 'setup') {
  await call('POST', 'setup')
  console.log('Tables are in place.')
} else if (action === 'person') {
  const [firstName, ...last] = rest
  if (firstName === undefined) stop('person needs a first name')
  const lastName = last.join(' ')
  const made = await call('POST', 'people', {
    firstName,
    ...(lastName === '' ? {} : { lastName }),
  })
  console.log(`playerId: ${made.playerId}`)
  console.log(`sign-in:  ${signInUrl(made.signIn)}`)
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
  const made = await call('POST', 'links', { playerId })
  console.log(`sign-in:  ${signInUrl(made.signIn)}`)
} else if (action === 'export') {
  console.log(JSON.stringify(await call('GET', 'export'), null, 2))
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
