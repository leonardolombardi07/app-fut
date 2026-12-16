/*
 * The one-day trial of AWS AppSync Events, done before production chose it
 * (docs/design/data-loading.md section 7), on an Event API made from
 * signals/appsync-events.yaml; kept to check a new Event API the same way. Run by the owner (it uses the publishing key);
 * it prints what it saw and never prints a key; only `phone` prints a link
 * holding a token for one throwaway trial channel.
 *
 *   node scripts/signals-trial.mjs claims     the first check: our token's claims decide a subscribe
 *   node scripts/signals-trial.mjs latency    publish over HTTP to arrival here, 30 times
 *   node scripts/signals-trial.mjs expiry     a connection whose token ends in 2 minutes, watched for 4
 *   node scripts/signals-trial.mjs phone      a link for a phone, then a signal every 2 s for 3 minutes
 *
 * Reads: SIGNALS_TRIAL_KEY_FILE (from scripts/signals-key.mjs), SIGNALS_ISSUER,
 * SIGNALS_APPSYNC_HTTP, SIGNALS_APPSYNC_REALTIME, SIGNALS_APPSYNC_API_KEY, and
 * for `phone` SIGNALS_TRIAL_PAGE (where signals/trial-phone.html is served).
 */
import { Buffer } from 'node:buffer'
import { createHash, webcrypto } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { setTimeout } from 'node:timers'
import { URLSearchParams } from 'node:url'
import { TextEncoder } from 'node:util'

/* Node 22 and later have it built in, as browsers do. */
const { WebSocket } = globalThis

function need(name) {
  const value = process.env[name]
  if (value === undefined || value === '') {
    console.error(`${name} is not set`)
    process.exit(2)
  }
  return value
}

const check = process.argv[2] ?? ''
const http = need('SIGNALS_APPSYNC_HTTP')
const realtime = need('SIGNALS_APPSYNC_REALTIME')
const apiKey = need('SIGNALS_APPSYNC_API_KEY')
const issuer = need('SIGNALS_ISSUER').replace(/\/+$/, '')
const jwk = JSON.parse(readFileSync(need('SIGNALS_TRIAL_KEY_FILE'), 'utf8'))
const key = await webcrypto.subtle.importKey(
  'jwk',
  { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d },
  { name: 'ECDSA', namedCurve: 'P-256' },
  false,
  ['sign'],
)

/** A channel as the API names it: `/signals/<kind letter>/<digest>`. */
function channel(kind, id) {
  const digest = createHash('sha256').update(`${kind}:${id}`).digest('hex').slice(0, 40)
  return `/signals/${kind.slice(0, 1)}/${digest}`
}

function base64url(text) {
  return Buffer.from(text).toString('base64url')
}

/** A token exactly as the API signs one (src/signals.ts), for the trial's channels. */
async function token(channels, seconds = 900) {
  const iat = Math.floor(Date.now() / 1000)
  const header = base64url(JSON.stringify({ alg: 'ES256', typ: 'JWT', kid: jwk.kid }))
  const payload = base64url(
    JSON.stringify({
      iss: issuer,
      sub: 'trial',
      aud: 'app-fut-signals',
      iat,
      auth_time: iat,
      exp: iat + seconds,
      channels,
    }),
  )
  const signature = await webcrypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    new TextEncoder().encode(`${header}.${payload}`),
  )
  return `${header}.${payload}.${Buffer.from(signature).toString('base64url')}`
}

/** A connection to the real-time endpoint, with every message kept and an outcome per subscribe. */
function connect(jwt) {
  const auth = { host: http, Authorization: jwt }
  const socket = new WebSocket(`wss://${realtime}/event/realtime`, [
    'aws-appsync-event-ws',
    `header-${base64url(JSON.stringify(auth))}`,
  ])
  const waiting = new Map()
  const events = []
  const state = { closed: undefined, keepAlives: 0, opened: Date.now() }
  /* Settles once: an ack, a refusal, a close, a failure or ten seconds of nothing. */
  let settle
  const ack = new Promise((resolve) => {
    settle = resolve
    setTimeout(() => resolve({ type: 'timeout' }), 10_000)
  })
  socket.addEventListener('error', () => settle({ type: 'socket error' }))
  socket.addEventListener('open', () => socket.send(JSON.stringify({ type: 'connection_init' })))
  socket.addEventListener('close', (event) => {
    state.closed = { at: Date.now(), code: event.code, reason: event.reason }
    settle({ type: 'closed', code: event.code })
  })
  socket.addEventListener('message', (message) => {
    const data = JSON.parse(String(message.data))
    if (data.type === 'connection_ack' || data.type === 'connection_error') settle(data)
    else if (data.type === 'ka') state.keepAlives += 1
    else if (data.type === 'data') events.push({ at: Date.now(), id: data.id, event: data.event })
    else if (waiting.has(data.id)) {
      waiting.get(data.id)(data)
      waiting.delete(data.id)
    } else
      console.log(
        `  (other message: ${data.type}${data.errors ? ` ${JSON.stringify(data.errors)}` : ''})`,
      )
  })
  let next = 0
  return {
    socket,
    events,
    state,
    ack,
    subscribe(name) {
      next += 1
      const id = `s${String(next)}`
      socket.send(JSON.stringify({ type: 'subscribe', id, channel: name, authorization: auth }))
      return new Promise((resolve) => {
        waiting.set(id, resolve)
        setTimeout(() => resolve({ type: 'timeout' }), 10_000)
      })
    },
  }
}

async function publish(name, body, headers = { 'x-api-key': apiKey }) {
  const response = await fetch(`https://${http}/event`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify({ channel: name, events: [JSON.stringify(body)] }),
  })
  return { status: response.status, text: (await response.text()).slice(0, 300) }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function quantile(values, q) {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
}

const mine = channel('group', `trial-${String(Date.now())}`)
const other = channel('group', 'someone-else')

if (check === 'claims') {
  const live = connect(await token([mine]))
  const connected = await live.ack
  console.log(`connected: ${connected.type} (want connection_ack)`)
  if (connected.type !== 'connection_ack') {
    console.log(
      `FIRST CHECK CANNOT RUN: the connection was not accepted ${JSON.stringify(connected)}`,
    )
    process.exit(1)
  }
  const named = await live.subscribe(mine)
  const notNamed = await live.subscribe(other)
  const wildcard = await live.subscribe('/signals/*')
  console.log(`1. subscribe to the channel the token names: ${named.type} (want subscribe_success)`)
  console.log(
    `2. subscribe to one it does not name: ${notNamed.type} ${JSON.stringify(notNamed.errors ?? '')} (want subscribe_error)`,
  )
  console.log(`3. subscribe to a wildcard: ${wildcard.type} (want subscribe_error)`)
  const sent = await publish(mine, { subject: 'core:trial', version: 1, origin: null })
  await sleep(2000)
  console.log(
    `4. publish with the API key: ${String(sent.status)}; heard ${String(live.events.length)} (want 200 and 1)`,
  )
  const withToken = await publish(
    mine,
    { subject: 'core:trial', version: 2, origin: null },
    {
      Authorization: await token([mine]),
    },
  )
  console.log(
    `5. publish with a page's token instead: ${String(withToken.status)} (want a refusal, 401 or 403)`,
  )
  const verdict =
    named.type === 'subscribe_success' &&
    notNamed.type !== 'subscribe_success' &&
    wildcard.type !== 'subscribe_success'
  console.log(
    verdict
      ? 'FIRST CHECK PASSES: our claims reach the handler'
      : 'FIRST CHECK FAILS: try a Lambda authorizer or Azure Web PubSub',
  )
  const forged = connect(`${(await token([other])).slice(0, -4)}AAAA`)
  const forgedAck = (await forged.ack).type
  console.log(
    `6. a token with a broken signature: ${forgedAck}, closed ${JSON.stringify(forged.state.closed ?? null)} (want no ack)`,
  )
  live.socket.close()
  forged.socket.close()
  process.exit(verdict ? 0 : 1)
}

if (check === 'latency') {
  const live = connect(await token([mine]))
  await live.ack
  await live.subscribe(mine)
  const took = []
  for (let n = 0; n < 30; n += 1) {
    const before = live.events.length
    const sentAt = Date.now()
    await publish(mine, { subject: 'core:trial', version: n, origin: null })
    while (live.events.length === before && Date.now() - sentAt < 5000) await sleep(5)
    took.push(live.events.length > before ? Date.now() - sentAt : 5000)
    await sleep(1000)
  }
  console.log(
    `publish over HTTP to arrival here, ms: median ${String(quantile(took, 0.5))} p95 ${String(quantile(took, 0.95))} max ${String(Math.max(...took))}`,
  )
  live.socket.close()
  process.exit(0)
}

if (check === 'expiry') {
  const live = connect(await token([mine], 120))
  await live.ack
  console.log(`subscribed: ${(await live.subscribe(mine)).type}; the token ends in 2 minutes`)
  for (let n = 0; n < 12; n += 1) {
    await sleep(20_000)
    const sent = await publish(mine, { subject: 'core:trial', version: n, origin: null })
    await sleep(1000)
    const seconds = Math.round((Date.now() - live.state.opened) / 1000)
    console.log(
      `  ${String(seconds)} s: publish ${String(sent.status)}, heard ${String(live.events.length)}, keep-alives ${String(live.state.keepAlives)}, closed ${JSON.stringify(live.state.closed ?? null)}`,
    )
  }
  console.log('Read: whether it was closed at about 120 s, or kept hearing after its token ended.')
  live.socket.close()
  process.exit(0)
}

if (check === 'phone') {
  const page = need('SIGNALS_TRIAL_PAGE')
  const jwt = await token([mine])
  const link = `${page}#${new URLSearchParams({ realtime, host: http, channel: mine, token: jwt })}`
  console.log(
    'Open this link on the phone, on 4G with Wi-Fi off (it holds a token for one trial channel, 15 minutes):',
  )
  console.log(link)
  console.log('Publishing a signal every 2 s for 3 minutes, starting in 20 s...')
  await sleep(20_000)
  for (let n = 0; n < 90; n += 1) {
    const sent = await publish(mine, {
      subject: 'core:trial',
      version: n,
      origin: null,
      sentAt: Date.now(),
    })
    if (sent.status !== 200)
      console.log(`  publish ${String(n)}: ${String(sent.status)} ${sent.text}`)
    await sleep(2000)
  }
  console.log('Done: read the median and p95 on the phone.')
  process.exit(0)
}

console.error('Usage: node scripts/signals-trial.mjs claims|latency|expiry|phone')
process.exit(2)
