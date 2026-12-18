/*
 * What a championship game's page asks, asked of the API now running, as the
 * organizer and as a plain member, for every game of the championships with
 * app-minted ids in production-shape.ndjson (scripts/rehearse/championship-shape.mjs):
 *
 * - the championship's subject (`cup:<id>`), whole: its games and their events
 *   (a championship with a game played must show its events);
 * - the game's media and reviews in the group's history, by the game's id
 *   (`?subject=history:<group>&match=<id>`), the championship's media by its
 *   id (`competition=<id>`), and the reader's own reviews (`reviewer=<id>`),
 *   which the page's review card reads.
 *
 * Any refusal fails it, and so does finding no game id longer than 100
 * characters: it must not pass with nothing to check (C27.20: the candidate
 * refused such an id in a history filter, and no rehearsal walked one).
 *
 *   node scripts/rehearse/game-pages.mjs <api url> <web url> <api log> <fixture> [<sessions file>]
 *
 * Signs in by the emailed link, read from the API's own log (a development
 * build): this machine only. The organizer's session is the account probe's
 * when its sessions file is given (scripts/rehearse/probe.mjs): the API sends
 * one link a minute per address, and the probe has just asked for one. The member is someone new, who joins Quinta by
 * its open invite the first time and is already in it after that.
 */
import { existsSync, readFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { URL } from 'node:url'

const [apiUrl, webUrl, logFile, fixture, sessionsFile] = process.argv.slice(2)
if (fixture === undefined) {
  console.error('usage: game-pages.mjs <api url> <web url> <api log> <fixture>')
  process.exit(2)
}
const started = Date.now()
const web = new URL(webUrl)
const headers = {
  origin: web.origin,
  'x-forwarded-host': web.host,
  'x-forwarded-proto': web.protocol.replace(':', ''),
  'content-type': 'application/json',
}
let failed = false

function say(step, answer, extra = {}) {
  const ok = answer.status >= 200 && answer.status < 300
  if (!ok) failed = true
  console.log(
    JSON.stringify({
      gamePages: step,
      status: answer.status,
      ok,
      ...extra,
      ...(ok ? {} : { said: answer.text.slice(0, 300) }),
    }),
  )
  return ok
}

function logText() {
  try {
    return readFileSync(logFile, 'utf8')
  } catch {
    return ''
  }
}

async function call(path, body, cookie, method = 'POST') {
  const answer = await fetch(apiUrl + path, {
    method,
    headers: { ...headers, ...(cookie === undefined ? {} : { cookie }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return {
    status: answer.status,
    text: await answer.text(),
    cookies: answer.headers.getSetCookie(),
  }
}

async function signIn(email) {
  const before = logText().length
  let asked = await call('/api/auth/sign-in/magic-link', { email })
  if (asked.status === 429) {
    await sleep(65_000)
    asked = await call('/api/auth/sign-in/magic-link', { email })
  }
  if (!say(`${email} asks for a link`, asked)) return undefined
  let token
  for (let attempt = 0; attempt < 40 && token === undefined; attempt++) {
    token = /#([A-Za-z0-9_-]{10,})/.exec(logText().slice(before))?.[1]
    if (token === undefined) await sleep(250)
  }
  if (token === undefined) {
    say(`${email} gets a link`, { status: 0, text: 'no link in the log' })
    return undefined
  }
  const verified = await call('/api/account/verify', { token })
  if (!say(`${email} signs in`, verified)) return undefined
  return verified.cookies.map((cookie) => cookie.split(';')[0]).join('; ')
}

/* The championships to walk: the fixture's own, those whose id is a UUID as the app mints it. */
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const championships = readFileSync(fixture, 'utf8')
  .split('\n')
  .filter((line) => line.includes('"resource":"competitions"'))
  .map((line) => JSON.parse(JSON.parse(line).data))
  .filter((row) => uuid.test(row.id))
  .map((row) => ({ id: row.id, groupId: row.groupId }))
if (championships.length === 0) {
  say('the fixture has a championship with app-minted ids', { status: 0, text: 'none' })
  process.exit(1)
}

/*
 * The member comes in by a link the organizer opens for this run: the
 * fixture's own links close on a date, and the run would start failing on
 * that day whatever the candidate is (2026-12-18).
 */
async function openInvite(organizer, groupId) {
  const opened = await call(
    '/api/v1/commands/createInvite',
    {
      commandId: 'c2720000-0000-4000-9000-000000000005',
      input: { inviteId: 'rehearsal-game-pages', groupId, requires: 'nothing' },
    },
    organizer,
  )
  return say(`the organizer opens a link to ${groupId}`, opened)
}

async function member(organizer) {
  const cookie = await signIn('game-pages@rehearsal.test')
  if (cookie === undefined) return undefined
  const state = JSON.parse((await call('/api/account/state', undefined, cookie, 'GET')).text)
  if (state.account?.playerId) return cookie
  const groupId = championships[0].groupId
  if (
    !say(
      'the member makes their profile',
      await call(
        '/api/account/profile',
        { firstName: 'Membro', lastName: 'Ensaio', birthDate: '1990-05-17' },
        cookie,
      ),
    )
  ) {
    return undefined
  }
  if (organizer === undefined || !(await openInvite(organizer, groupId))) return undefined
  const joined = await call(
    '/api/v1/commands/joinByInvite',
    {
      commandId: 'c2720000-0000-4000-9000-000000000001',
      input: {
        inviteId: 'rehearsal-game-pages',
        playerId: 'c2720000-0000-4000-9000-000000000002',
        membershipId: 'c2720000-0000-4000-9000-000000000003',
        attendanceId: 'c2720000-0000-4000-9000-000000000004',
        firstName: 'Membro',
        lastName: 'Ensaio',
        goalkeeper: false,
        answer: 'in',
        phoneConfirmed: false,
      },
    },
    cookie,
  )
  return say(`the member joins ${groupId} by its invite`, joined) ? cookie : undefined
}

let longest = 0
let games = 0
async function walk(who, cookie) {
  const state = await call('/api/account/state', undefined, cookie, 'GET')
  const reader = state.status === 200 ? JSON.parse(state.text).account?.playerId : undefined
  if (reader === undefined) {
    say(`${who} has a player`, {
      status: state.status === 200 ? 0 : state.status,
      text: state.text,
    })
    return
  }
  for (const { id, groupId } of championships) {
    const asked = await call('/api/v1/subjects', { subjects: [{ key: `cup:${id}` }] }, cookie)
    if (!say(`${who} reads championship ${id}`, asked)) continue
    const answer = JSON.parse(asked.text).subjects[0]
    if (answer?.kind !== 'whole') {
      say(`${who} sees championship ${id}`, { status: 0, text: `answered ${String(answer?.kind)}` })
      continue
    }
    const matches = (answer.rows.matches ?? []).filter((row) => row.context?.competitionId === id)
    const events = (answer.rows.matchEvents ?? []).filter((row) =>
      matches.some((match) => match.id === row.matchId),
    )
    if (matches.length === 0) {
      say(`${who} sees the games of ${id}`, { status: 0, text: 'no game' })
      continue
    }
    if (matches.some((match) => match.status !== 'scheduled') && events.length === 0) {
      say(`${who} sees the events of ${id}`, { status: 0, text: 'games played, no event' })
    }
    console.log(
      JSON.stringify({
        gamePages: `${who} sees ${id}`,
        games: matches.length,
        events: events.length,
      }),
    )
    const history = `history:${groupId}`
    say(
      `${who} reads the championship's media`,
      await call(`/api/v1/media?subject=${history}&competition=${id}`, undefined, cookie, 'GET'),
    )
    say(
      `${who} reads their own reviews`,
      await call(`/api/v1/reviews?subject=${history}&reviewer=${reader}`, undefined, cookie, 'GET'),
    )
    for (const match of matches) {
      games += 1
      longest = Math.max(longest, match.id.length)
      for (const resource of ['media', 'reviews']) {
        say(
          `${who} reads a game's ${resource}`,
          await call(
            `/api/v1/${resource}?subject=${history}&match=${encodeURIComponent(match.id)}`,
            undefined,
            cookie,
            'GET',
          ),
          { match: match.id, length: match.id.length },
        )
      }
    }
  }
}

const kept =
  sessionsFile !== undefined && existsSync(sessionsFile)
    ? JSON.parse(readFileSync(sessionsFile, 'utf8').replace(/^\uFEFF/, '')).organizer?.cookie
    : undefined
const organizer = kept ?? (await signIn('organizer@rehearsal.test'))
if (organizer !== undefined) await walk('the organizer', organizer)
const plain = await member(organizer)
if (plain !== undefined) await walk('a member', plain)

if (longest <= 100) {
  say('a game id longer than 100 characters was asked', {
    status: 0,
    text: `longest ${String(longest)}`,
  })
}
console.log(
  JSON.stringify({
    gamePages: 'done',
    ok: !failed,
    championships: championships.length,
    games,
    longest,
    ms: Date.now() - started,
  }),
)
process.exit(failed ? 1 : 0)
