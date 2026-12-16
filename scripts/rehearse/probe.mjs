/*
 * What accounts meet on the API that is running, as rehearse.ps1 left it,
 * after a release and after its rollback: so a build that still names a
 * dropped column or table is caught where people would meet it, not only by
 * `health`, which reads no account.
 *
 * - Every account an earlier probe of this run signed in (their sessions are
 *   kept in <sessions file>) reads itself. The first probe of a run signs in
 *   the fixture's organizer, an account from before the chain, who also
 *   writes: their contact, and a guest of their group (`updatePlayer`), so
 *   the build after a release that changed a Player's shape reads one it
 *   wrote, through the list of players. Someone who only signed up has no Person yet (no profile), so
 *   may read but not act: that is the app, not a failure.
 * - Someone new signs up by emailed link, and is kept for the next probes.
 *
 * An emailed link is asked for at most once per address: the API allows one a
 * minute to an address. From one machine it allows five asks until a minute
 * passes with none, so an ask refused for that waits a minute and asks again. The link is read
 * from the API's own log, which a development build writes it to, so this is
 * for stores on this machine only. Each step is a JSON line; it exits 1 if any
 * answer is not a success.
 *
 *   node scripts/rehearse/probe.mjs <api url> <web url> <api log> <label> <sessions file>
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { URL } from 'node:url'

const [apiUrl, webUrl, logFile, label, sessionsFile] = process.argv.slice(2)
if (sessionsFile === undefined) {
  console.error('usage: probe.mjs <api url> <web url> <api log> <label> <sessions file>')
  process.exit(2)
}
const web = new URL(webUrl)
const headers = {
  origin: web.origin,
  'x-forwarded-host': web.host,
  'x-forwarded-proto': web.protocol.replace(':', ''),
  'content-type': 'application/json',
}
let failed = false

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
  const text = await answer.text()
  return { status: answer.status, text: text.slice(0, 300), cookies: answer.headers.getSetCookie() }
}

/**
 * One command as today's web app sends a signed-in person's: in a batch. The
 * API refuses a money command sent alone from the web (an older build's way,
 * `apps/api/src/http.ts`); the batch's one outcome stands for the answer.
 */
async function sent(name, commandId, input, cookie) {
  const answer = await fetch(`${apiUrl}/api/v1/commands`, {
    method: 'POST',
    headers: { ...headers, cookie },
    body: JSON.stringify({ commands: [{ name, commandId, input }] }),
  })
  const text = await answer.text()
  const outcome = answer.status === 200 ? JSON.parse(text).outcomes?.[0] : undefined
  const status =
    outcome === undefined ? answer.status : outcome.outcome === 'applied' ? 200 : outcome.status
  return { status, text: text.slice(0, 300), cookies: answer.headers.getSetCookie() }
}

function say(step, answer) {
  const ok = answer.status >= 200 && answer.status < 300
  if (!ok) failed = true
  console.log(
    JSON.stringify({
      probe: step,
      status: answer.status,
      ok,
      ...(ok ? {} : { said: answer.text }),
    }),
  )
  return ok
}

/* The emailed link's token: the first one the log gains after asking. */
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

/** An account already signed in reads itself; one with a profile also writes. */
async function uses(who, { cookie, acts }) {
  say(`${who} reads their account`, await call('/api/account/state', undefined, cookie, 'GET'))
  if (!acts) return
  say(
    `${who} writes (setContact)`,
    await call(
      '/api/v1/commands/setContact',
      {
        commandId: `probe-${label}-${who.replaceAll(' ', '-')}`,
        input: { channel: 'whatsapp', entry: { value: '5521999990001', audience: 'groups' } },
      },
      cookie,
    ),
  )
  const players = await playersOf(who, cookie)
  if (players === undefined) return
  const guest = players.find(
    (player) => player.groupId !== undefined && player.personId === undefined,
  )
  if (guest === undefined) {
    say(`${who} finds a guest`, { status: 0, text: 'no guest in their groups' })
    return
  }
  say(
    `${who} rewrites a guest (updatePlayer)`,
    await sent(
      'updatePlayer',
      `probe-${label}-${who.replaceAll(' ', '-')}-player`,
      { playerId: guest.id, nickname: `probe ${label}` },
      cookie,
    ),
  )
  await playersOf(`${who} again`, cookie)
}

/**
 * The Players of the account's groups, as a screen reads them: its groups
 * (`myGroups`), then each group's core subject. `call` keeps a short excerpt
 * for the log; the answers themselves are read whole.
 */
async function playersOf(who, cookie) {
  const asked = await readWhole('/api/v1/queries/myGroups', { input: {} }, cookie)
  if (!say(`${who} reads their groups`, asked)) return undefined
  const groups = asked.body.result.groups.map((group) => group.groupId)
  if (groups.length === 0) return []
  const read = await readWhole(
    '/api/v1/subjects',
    { subjects: groups.slice(0, 20).map((group) => ({ key: `core:${group}` })) },
    cookie,
  )
  if (!say(`${who} reads the players`, read)) return undefined
  return read.body.subjects.flatMap((subject) =>
    subject.kind === 'whole' ? (subject.rows.players ?? []) : [],
  )
}

async function readWhole(path, body, cookie) {
  const answer = await fetch(apiUrl + path, {
    method: 'POST',
    headers: { ...headers, cookie },
    body: JSON.stringify(body),
  })
  const text = await answer.text()
  const ok = answer.status >= 200 && answer.status < 300
  return {
    status: answer.status,
    text: text.slice(0, 300),
    body: ok ? JSON.parse(text) : undefined,
  }
}

const sessions = existsSync(sessionsFile)
  ? JSON.parse(readFileSync(sessionsFile, 'utf8').replace(/^\uFEFF/, ''))
  : {}
try {
  if (Object.keys(sessions).length === 0) {
    const organizer = await signIn('organizer@rehearsal.test')
    if (organizer !== undefined) sessions.organizer = { cookie: organizer, acts: true }
  }
  for (const [who, session] of Object.entries(sessions)) await uses(who, session)
  const newcomer = await signIn(`probe-${label}-${Date.now().toString(36)}@rehearsal.test`)
  if (newcomer !== undefined) {
    say(
      `${label} newcomer reads itself`,
      await call('/api/account/state', undefined, newcomer, 'GET'),
    )
    sessions[`${label} newcomer`] = { cookie: newcomer, acts: false }
  }
} catch (error) {
  failed = true
  console.log(
    JSON.stringify({
      probe: 'error',
      said: error instanceof Error ? error.message : String(error),
    }),
  )
}
writeFileSync(sessionsFile, JSON.stringify(sessions))
process.exit(failed ? 1 : 0)
