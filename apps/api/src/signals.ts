import { createHash, randomUUID, webcrypto } from 'node:crypto'
import { z } from 'zod'

type CryptoKey = webcrypto.CryptoKey
import {
  channelTag,
  readerChannels,
  type Signal,
  type SignalChannel,
  type SignalsConnection,
  type SubjectKey,
} from '@repo/domain'
import { currentRequest, describeError, writeLine } from './context'
import { keepWorking } from './report'
import { database, text } from './sql'

/*
 * The `signals` port (docs/design/data-loading.md section 7, docs/backend.md
 * "Signals"): after a write commits, each subject it moved is told on its
 * channels as `{ subject, version, origin }`; a page listens with a token
 * this API signs, naming exactly the channels of the person's groups, their
 * own and the days they were hired for, subscribe only. No row and no
 * resource name passes through the vendor, and none of its keys signs a
 * token: the API is the token's issuer (OpenID Connect discovery and keys
 * under `/api/signals`), so a vendor is swapped by changing the adapter.
 *
 * A lost publish costs one turn of the poll (`/api/v1/changes`), which stays
 * for good; so publishing never fails a write and never holds its answer.
 *
 * Adapters, by `SIGNALS`: `appsync` (AWS AppSync Events), `fake` (kept in
 * this process: local runs and proofs, never production), else none.
 */

/** A token lives this long; the page asks again a minute before it ends. */
export const tokenSeconds = 15 * 60

/** The audience of every token: what the vendor checks it was issued for. */
export const tokenAudience = 'app-fut-signals'

/** AppSync takes at most five events in one publish. */
const perPublish = 5

/**
 * At most this many publishes for one write. A write that moves more subjects
 * (an operator's change, a row upgrade, a replay) tells none: the poll and a
 * reconnect's "since" read cover it, and nobody is flooded.
 */
const publishesPerWrite = 40

/** An origin as a page names itself (`x-client-id`): short, plain characters, else none. */
function originOf(value: string | null): string | null {
  return value !== null && /^[A-Za-z0-9][\w.:-]{0,99}$/.test(value) ? value : null
}

/** A publish that has not answered in this long is given up: the poll covers it. */
const publishWithin = 3000

type Adapter = {
  vendor: 'appsync' | 'fake'
  /** The channel's name at the vendor. */
  nameOf: (channel: SignalChannel) => string
  publish: (name: string, signals: readonly Signal[]) => Promise<void>
  connection: (token: string, expiresAt: string, channels: SignalChannel[]) => SignalsConnection
}

function env(name: string): string | undefined {
  const value = process.env[name]
  return value === undefined || value === '' ? undefined : value
}

/* ----------------------------- Channel names ----------------------------- */

/**
 * A vendor-safe name: a channel segment takes letters, digits and dashes
 * only, at most 50, and ids are any text. A digest of the channel stands
 * for it, the same in every instance, and says nothing of the id.
 */
function digestOf(channel: SignalChannel): string {
  return createHash('sha256').update(channelTag(channel)).digest('hex').slice(0, 40)
}

const kindLetter = { group: 'g', person: 'p', day: 'd', public: 'c' } as const

/* --------------------------------- Keys ---------------------------------- */

/** An EC P-256 key as JSON (RFC 7517); `d` only in the private part. */
const EcKey = z.object({
  kty: z.literal('EC'),
  crv: z.literal('P-256'),
  x: z.string().min(1),
  y: z.string().min(1),
  d: z.string().min(1).optional(),
  kid: z.string().min(1).optional(),
})
type EcKey = z.infer<typeof EcKey>

/** What the key endpoint publishes of a key: never `d`. */
type PublicKey = {
  kty: 'EC'
  crv: 'P-256'
  x: string
  y: string
  kid: string
  alg: 'ES256'
  use: 'sig'
}

type SigningKey = { kid: string; key: CryptoKey; jwk: PublicKey }

let signing: Promise<SigningKey> | undefined

function publicPart(jwk: EcKey, kid: string): PublicKey {
  return { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, kid, alg: 'ES256', use: 'sig' }
}

/** A key from a variable, which must hold an EC P-256 JWK: anything else stops the adapter loudly. */
function keyFrom(name: string, text: string): EcKey {
  const parsed = EcKey.safeParse(JSON.parse(text))
  if (!parsed.success) throw new Error(`${name} is not an EC P-256 JWK`)
  return parsed.data
}

/**
 * The key tokens are signed with: `SIGNALS_KEY`, a private EC P-256 JWK with
 * a `kid` (made once by `scripts/signals-key.mjs`). Without it, a key made
 * for this process alone, only for the fake adapter: its tokens die with
 * the process, which is all a local run needs.
 */
async function signingKey(): Promise<SigningKey> {
  signing ??= (async () => {
    const given = env('SIGNALS_KEY')
    if (given !== undefined) {
      const jwk = keyFrom('SIGNALS_KEY', given)
      if (jwk.d === undefined) throw new Error('SIGNALS_KEY has no private part (d)')
      const kid = jwk.kid ?? 'signals'
      const key = await webcrypto.subtle.importKey(
        'jwk',
        { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d },
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['sign'],
      )
      return { kid, key, jwk: publicPart(jwk, kid) }
    }
    const pair = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
      'sign',
      'verify',
    ])
    const kid = `process-${randomUUID().slice(0, 8)}`
    const exported = EcKey.parse(await webcrypto.subtle.exportKey('jwk', pair.publicKey))
    return { kid, key: pair.privateKey, jwk: publicPart(exported, kid) }
  })()
  return await signing
}

function base64url(bytes: Uint8Array | string): string {
  return Buffer.from(bytes).toString('base64url')
}

/** The address tokens name as their issuer; the vendor fetches its keys from there. */
export function issuer(): string | undefined {
  const given =
    env('SIGNALS_ISSUER') ??
    (env('AUTH_URL') === undefined ? undefined : `${env('AUTH_URL') ?? ''}/api/signals`)
  return given?.replace(/\/+$/, '')
}

/** A JWT (ES256) that lets its holder subscribe to `names` and nothing else. */
async function signToken(subject: string, names: readonly string[], now: Date): Promise<string> {
  const { kid, key } = await signingKey()
  const iat = Math.floor(now.getTime() / 1000)
  const header = { alg: 'ES256', typ: 'JWT', kid }
  const payload = {
    iss: issuer() ?? 'local',
    sub: subject,
    aud: tokenAudience,
    iat,
    auth_time: iat,
    exp: iat + tokenSeconds,
    channels: names,
  }
  const signed = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(payload))}`
  /* WebCrypto signs ECDSA as r and s side by side: exactly what a JWS carries. */
  const signature = await webcrypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    new TextEncoder().encode(signed),
  )
  return `${signed}.${base64url(new Uint8Array(signature))}`
}

/** `GET /api/signals/jwks`: the keys a vendor checks tokens with, the previous one too while it may still be in use. */
export async function jwks(): Promise<{ keys: PublicKey[] }> {
  const keys = [(await signingKey()).jwk]
  const previous = env('SIGNALS_KEY_PREVIOUS')
  if (previous !== undefined) {
    const jwk = keyFrom('SIGNALS_KEY_PREVIOUS', previous)
    keys.push(publicPart(jwk, jwk.kid ?? 'previous'))
  }
  return { keys }
}

/** `GET /api/signals/.well-known/openid-configuration`: where the vendor finds the keys. */
export function discovery(): Record<string, unknown> | undefined {
  const iss = issuer()
  if (iss === undefined) return undefined
  return {
    issuer: iss,
    jwks_uri: `${iss}/jwks`,
    id_token_signing_alg_values_supported: ['ES256'],
    response_types_supported: ['id_token'],
    subject_types_supported: ['public'],
  }
}

/* ------------------------------- Adapters -------------------------------- */

/**
 * AWS AppSync Events: an Event API whose namespace (`SIGNALS_APPSYNC_NAMESPACE`,
 * `signals` by default) lets a page subscribe with our token (OpenID Connect,
 * its `onSubscribe` handler checking the path against the token's
 * `channels`) and lets only this API publish, with the namespace's API key.
 * `apps/api/signals/appsync-events.yaml` makes it.
 */
function appsync(): Adapter | undefined {
  const http = env('SIGNALS_APPSYNC_HTTP')
  const realtime = env('SIGNALS_APPSYNC_REALTIME')
  const apiKey = env('SIGNALS_APPSYNC_API_KEY')
  if (http === undefined || realtime === undefined || apiKey === undefined) return undefined
  if (env('SIGNALS_KEY') === undefined || issuer() === undefined) return undefined
  const namespace = env('SIGNALS_APPSYNC_NAMESPACE') ?? 'signals'
  function nameOf(channel: SignalChannel): string {
    return `/${namespace}/${kindLetter[channel.kind]}/${digestOf(channel)}`
  }
  return {
    vendor: 'appsync',
    nameOf,
    async publish(name, signals) {
      const response = await fetch(`https://${http}/event`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': apiKey },
        body: JSON.stringify({
          channel: name,
          events: signals.map((signal) => JSON.stringify(signal)),
        }),
        signal: AbortSignal.timeout(publishWithin),
      })
      if (!response.ok) {
        throw new Error(
          `AppSync answered ${String(response.status)}: ${(await response.text()).slice(0, 200)}`,
        )
      }
    },
    connection(token, expiresAt, channels) {
      return {
        vendor: 'appsync',
        url: `wss://${realtime}/event/realtime`,
        host: http,
        token,
        expiresAt,
        channels: channels.map((channel) => ({ channel, name: nameOf(channel) })),
      }
    },
  }
}

/** What the fake adapter was told, oldest first: read by proofs, never served. */
export type Told = { name: string; signals: readonly Signal[]; at: number }

const told: Told[] = []
const listeners = new Set<(message: Told) => void>()

/** Everything published through the fake adapter since the process started (the last thousand). */
export function toldSoFar(): readonly Told[] {
  return told
}

/** Hear the fake adapter's publishes in this process, as a page would hear the vendor's. */
export function listenToFake(listener: (message: Told) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function fake(): Adapter {
  function nameOf(channel: SignalChannel): string {
    return `/fake/${kindLetter[channel.kind]}/${digestOf(channel)}`
  }
  return {
    vendor: 'fake',
    nameOf,
    publish(name, signals) {
      const message = { name, signals, at: Date.now() }
      told.push(message)
      if (told.length > 1000) told.shift()
      for (const listener of listeners) listener(message)
      return Promise.resolve()
    },
    connection(token, expiresAt, channels) {
      return {
        vendor: 'fake',
        token,
        expiresAt,
        channels: channels.map((channel) => ({ channel, name: nameOf(channel) })),
      }
    },
  }
}

/** The adapter `SIGNALS` names, if it is configured; read per use, so a test may set it. */
export function adapter(): Adapter | undefined {
  const chosen = env('SIGNALS')
  if (chosen === 'appsync') return appsync()
  if (chosen === 'fake' && env('VERCEL_ENV') !== 'production') return fake()
  return undefined
}

/* --------------------------------- Uses ---------------------------------- */

/** Who a token is for when nobody is signed in: a visitor on a public page. */
const visitorSubject = 'visitor'

/**
 * Whether the typed engine serves the store. On the rows engine (after
 * `backend.mjs move --back`) a write publishes nothing and the feed tells no
 * subject, so a socket would subscribe and hear nothing, and the page would
 * have no move to judge it deaf by (docs/design/data-loading.md section 17):
 * there, nobody is handed a socket and every page polls at today's pace. Read
 * per ask, never cached: an instance must not keep handing out sockets after
 * a move back. A store that cannot be read answers no too.
 */
async function servedByTyped(): Promise<boolean> {
  try {
    const [meta] = await database().query('SELECT engine FROM store_meta WHERE id = 1')
    return meta !== undefined && text(meta, 'engine') === 'typed'
  } catch {
    return false
  }
}

/**
 * How a reader listens: their channels, and the public channel of the page
 * they are on, if any, named at the vendor, under a token for exactly those.
 * A visitor (no reader) gets the public channel alone.
 */
export async function connectionFor(
  reader: { actor: string; groups: Iterable<string>; days: Iterable<string> } | null,
  shown: SignalChannel | undefined,
  now: Date,
): Promise<SignalsConnection> {
  const chosen = adapter()
  if (chosen === undefined) return { vendor: 'none' }
  if (!(await servedByTyped())) return { vendor: 'none' }
  const channels = [
    ...(reader === null ? [] : readerChannels(reader)),
    ...(shown === undefined ? [] : [shown]),
  ]
  if (channels.length === 0) return { vendor: 'none' }
  const names = channels.map((channel) => chosen.nameOf(channel))
  const token = await signToken(reader?.actor ?? visitorSubject, names, now)
  const expiresAt = new Date(now.getTime() + tokenSeconds * 1000).toISOString()
  return chosen.connection(token, expiresAt, channels)
}

/**
 * Tell each channel the subjects a committed write moved, one publish per
 * channel (in fives), after the answer: kept alive on Vercel until done,
 * never thrown, and written as its own line (`signals.publish`) with how
 * long it took, since the request's line is already out.
 */
export function publishAfterCommit(
  moved: readonly { subject: SubjectKey; version: number; channels: readonly SignalChannel[] }[],
  origin: string | null,
): void {
  const chosen = adapter()
  if (chosen === undefined) return
  const byName = new Map<string, Signal[]>()
  for (const entry of moved) {
    for (const channel of entry.channels) {
      const name = chosen.nameOf(channel)
      const list = byName.get(name) ?? []
      /* Which page wrote is nobody's business on a channel anyone may hear. */
      const from = channel.kind === 'public' ? null : originOf(origin)
      list.push({ subject: entry.subject, version: entry.version, origin: from })
      byName.set(name, list)
    }
  }
  if (byName.size === 0) return
  const started = performance.now()
  /* Read now: the line is written after the request's own, and names it. */
  const requestId = currentRequest()?.requestId ?? null
  const batches: [string, Signal[]][] = []
  for (const [name, signals] of byName) {
    for (let at = 0; at < signals.length; at += perPublish) {
      batches.push([name, signals.slice(at, at + perPublish)])
    }
  }
  if (batches.length > publishesPerWrite) {
    writeLine({
      level: 'info',
      event: 'signals.publish',
      requestId,
      vendor: chosen.vendor,
      channels: byName.size,
      publishes: 0,
      skipped: batches.length,
    })
    return
  }
  const sends = batches.map(([name, signals]) => chosen.publish(name, signals))
  const work = Promise.allSettled(sends).then((results) => {
    const failed = results.filter((result) => result.status === 'rejected')
    const first = failed[0]
    writeLine({
      level: failed.length > 0 ? 'warn' : 'info',
      event: 'signals.publish',
      requestId,
      vendor: chosen.vendor,
      channels: byName.size,
      publishes: sends.length,
      failed: failed.length,
      durationMs: Math.round(performance.now() - started),
      ...(first === undefined ? {} : { error: describeError(first.reason) }),
    })
  })
  keepWorking(work)
}
