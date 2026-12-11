import { oauthProviderAuthServerMetadata } from '@better-auth/oauth-provider'
import { Instant, isMinorOn } from '@repo/domain'
import { auth, authConfig } from './auth'
import { describeError, note, writeLine } from './context'
import { addressKey, countOne, overCount } from './limit'
import { observe } from './observe'
import { firstScopes, mcpPath, type AgentScope } from './oauth'
import { accountOf } from './session'
import { database } from './sql'
import { read } from './store'

/*
 * The HTTP side of OAuth for agents (`oauth.ts`): the two metadata documents
 * a connector discovers, the challenge `/api/mcp` answers without a good
 * token, and what this app checks before Better Auth's provider sees a
 * request (limits, the consent's origin, who may grant).
 *
 * **Which origin is the issuer.** `AUTH_URL`, the web app's: sign-in and
 * consent are its pages, its session cookie is first-party there, and a
 * person sees that address in the browser when they allow a connector. The
 * issuer is `AUTH_URL` + `/api/auth`, so its metadata is at
 * `/.well-known/oauth-authorization-server/api/auth` (RFC 8414 with the path
 * inserted), on the web app (which passes it here) and on the API's own
 * address alike. A connector is given `AUTH_URL` + `/api/mcp`; given the
 * API's own address (`API_PUBLIC_URL` + `/api/mcp`) it works too, sends the
 * person to the same pages, and gets a token for that address.
 */

const noStore = { 'cache-control': 'no-store' }

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...noStore, ...headers },
  })
}

/** The origin people used: what the web app's forward says (`x-forwarded-host`), else the request's own. */
function publicOrigin(request: Request): string {
  const host = request.headers.get('x-forwarded-host')
  const proto = request.headers.get('x-forwarded-proto')
  if (host !== null && /^[A-Za-z0-9.-]+(:\d+)?$/.test(host)) {
    return `${proto === 'http' ? 'http' : 'https'}://${host}`.toLowerCase()
  }
  return new URL(request.url).origin
}

/**
 * The resource a request is about: the configured identifier on the origin
 * it came to, else the web app's. Only ever one of the configured ones, so
 * a forged host header chooses nothing that was not already allowed.
 */
function resourceAt(request: Request, resources: readonly string[]): string {
  const origin = publicOrigin(request)
  return resources.find((resource) => new URL(resource).origin === origin) ?? resources[0] ?? ''
}

/** The resource identifier a request to `/api/mcp` is for: what its token's audience must name. */
export function resourceFor(request: Request): string {
  return resourceAt(request, authConfig()?.agentResources ?? [])
}

function metadataUrl(resource: string): string {
  const url = new URL(resource)
  return `${url.origin}/.well-known/oauth-protected-resource${url.pathname}`
}

/** Characters RFC 6750 allows inside a quoted challenge parameter. */
function quoted(value: string): string {
  return value.replace(/["\\]/g, "'").replace(/[^\x20-\x7e]/g, ' ')
}

/**
 * `WWW-Authenticate` for `/api/mcp` (MCP authorization, RFC 6750, RFC 9728):
 * where the resource's metadata is, and the scopes to ask for. Absent when
 * sign-in is not configured: there is nothing to send a connector to.
 */
export function challenge(
  request: Request,
  scopes: readonly (AgentScope | 'offline_access')[],
  error?: { code: 'invalid_token' | 'insufficient_scope'; description: string },
): Record<string, string> {
  const config = authConfig()
  if (config === null) return {}
  const parts = [
    `resource_metadata="${metadataUrl(resourceAt(request, config.agentResources))}"`,
    `scope="${scopes.join(' ')}"`,
  ]
  if (error !== undefined) {
    parts.push(`error="${error.code}"`, `error_description="${quoted(error.description)}"`)
  }
  return { 'www-authenticate': `Bearer ${parts.join(', ')}` }
}

/** Whether a connector can be sent through sign-in here at all. */
export function agentsSignIn(): boolean {
  return authConfig() !== null
}

/** RFC 9728: what the MCP endpoint is and who issues its tokens. */
function protectedResource(request: Request): Response {
  const config = authConfig()
  if (config === null) return json(404, { error: 'not_found' })
  return json(
    200,
    {
      resource: resourceAt(request, config.agentResources),
      authorization_servers: [`${config.url}${config.basePath}`],
      /* The minimal set, without `offline_access` (MCP authorization: scope selection). */
      scopes_supported: ['read', 'write', 'sensitive'],
      bearer_methods_supported: ['header'],
      resource_name: 'Football groups and championships',
    },
    { 'cache-control': 'public, max-age=300' },
  )
}

/** What the provider's document names that is shut here (`unusedOauthPaths`): left out of it. */
const shutFields = /^(introspection_|userinfo_|end_session_)/

/** RFC 8414, as the provider writes it: the same at every address it is asked on. */
async function authorizationServer(request: Request): Promise<Response> {
  const instance = auth()
  if (instance === null) return json(404, { error: 'not_found' })
  const written = await oauthProviderAuthServerMetadata(instance)(request)
  if (!written.ok) return written
  const document: unknown = await written.json()
  if (typeof document !== 'object' || document === null) return json(500, { error: 'server_error' })
  return json(
    200,
    Object.fromEntries(Object.entries(document).filter(([key]) => !shutFields.test(key))),
    { 'cache-control': 'public, max-age=300' },
  )
}

/**
 * `/.well-known/*` at the root of either origin. The protected resource is
 * asked for with the MCP path inserted, or bare; the authorization server
 * with the issuer's path inserted, or bare (a 2025-03 client asks the
 * server's origin itself).
 */
async function answerWellKnown(request: Request): Promise<Response> {
  const path = new URL(request.url).pathname
  if (
    path === `/.well-known/oauth-protected-resource${mcpPath}` ||
    path === '/.well-known/oauth-protected-resource'
  ) {
    note({ caller: 'anonymous' })
    return protectedResource(request)
  }
  if (
    path === '/.well-known/oauth-authorization-server/api/auth' ||
    path === '/.well-known/oauth-authorization-server'
  ) {
    note({ caller: 'anonymous' })
    return await authorizationServer(request)
  }
  return json(404, { error: 'not_found' })
}

/** `/.well-known/*`, observed. Never throws. */
export function handleWellKnown(request: Request): Promise<Response> {
  return observe(request, async () => {
    try {
      return await answerWellKnown(request)
    } catch (error) {
      note({ error })
      return json(500, { error: 'server_error' })
    }
  })
}

/*
 * Limits, beside the provider's own per-address ones. A connector's backend
 * registers clients and trades codes for many people from few addresses, so
 * the per-address counts are generous. Nothing counts everyone together as a
 * limit: registration needs no account, so anyone could spend a shared
 * budget and shut every other connector out. The total is logged instead
 * (`oauth.registrations`, docs/operations.md), and what junk it leaves is
 * swept (`sweepWhenDue`).
 */
const registrationsPerAddressHour = 30
/** Each time the hour's total passes a multiple of this, one `warn` line says so. */
const registrationsNoticedPerHour = 600
const authorizesPerAddressMinute = 60
const tokensPerAddressMinute = 600

function slowDown(seconds: number): Response {
  note({ outcome: 'limited' })
  return json(
    429,
    { error: 'temporarily_unavailable', error_description: 'Too many requests: retry later' },
    { 'retry-after': String(seconds) },
  )
}

/** Counted, never refused: a line to alert on when registrations surge. */
async function countRegistration(): Promise<void> {
  const { count } = await countOne('register', 'all', 'hour')
  if (count % registrationsNoticedPerHour === 0) {
    writeLine({
      level: 'warn',
      event: 'oauth.registrations',
      message: 'Client registrations this hour',
      count,
    })
  }
}

/** Clients nobody consented to and that hold no token, older than this, are deleted. */
const unusedClientHours = 24
/** Spent tokens are kept this long past their expiry, then deleted. */
const spentTokenHours = 24
/** Rows one sweep deletes from each table at most: a sweep stays short, the next one goes on. */
const sweepBatch = 1000

/**
 * Delete what nobody can use any more: access and refresh tokens a day past
 * their expiry (a rotated or revoked refresh token is kept until then, so a
 * replay of it is still caught and revokes its family), and clients of
 * either kind (registered, or made from a metadata document) that nobody
 * consented to and that hold no token, a day after they were made.
 */
async function sweep(): Promise<void> {
  const db = database()
  await db.query(
    `DELETE FROM auth_oauth_access_token WHERE id IN (
       SELECT id FROM auth_oauth_access_token
       WHERE expires_at < now() - ($1::integer * interval '1 hour') LIMIT $2)`,
    [spentTokenHours, sweepBatch],
  )
  await db.query(
    `DELETE FROM auth_oauth_refresh_token WHERE id IN (
       SELECT id FROM auth_oauth_refresh_token
       WHERE expires_at < now() - ($1::integer * interval '1 hour') LIMIT $2)`,
    [spentTokenHours, sweepBatch],
  )
  await db.query(
    `DELETE FROM auth_oauth_client WHERE id IN (
       SELECT c.id FROM auth_oauth_client c
       WHERE c.created_at < now() - ($1::integer * interval '1 hour')
         AND NOT EXISTS (SELECT 1 FROM auth_oauth_consent g WHERE g.client_id = c.client_id)
         AND NOT EXISTS (SELECT 1 FROM auth_oauth_refresh_token r WHERE r.client_id = c.client_id)
         AND NOT EXISTS (SELECT 1 FROM auth_oauth_access_token a WHERE a.client_id = c.client_id)
       ORDER BY c.created_at LIMIT $2)`,
    [unusedClientHours, sweepBatch],
  )
}

/** When this instance last asked whether a sweep is due. */
let sweepAskedAt = 0

/**
 * Sweep at most once a minute across every instance (the first request of
 * a minute wins, counted in `store_limits`), on OAuth traffic: registration,
 * authorize and the token endpoint, which every connector calls at least
 * hourly to refresh. It does not depend on registrations. There is no worker
 * yet; when there is one, this becomes its job, every few minutes, and the
 * call here goes (docs/backend.md, "Agents"). Never fails the request.
 */
async function sweepWhenDue(): Promise<void> {
  const now = Date.now()
  if (now - sweepAskedAt < 60_000) return
  sweepAskedAt = now
  try {
    const { count } = await countOne('oauth-sweep', 'all', 'minute')
    if (count === 1) await sweep()
  } catch (error) {
    writeLine({ level: 'error', event: 'oauth.sweep', ...describeError(error) })
  }
}

/** A write from a page of this site: the cookie alone is not enough (as `account.ts`). */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')
  return origin !== null && (authConfig()?.trustedOrigins.includes(origin) ?? false)
}

/** Why a person may not grant an agent anything: the consent page has words for each. */
type ConsentRefusal = 'signedOut' | 'noPlayer' | 'minor'

/**
 * Who is consenting: an account with a player that is not a minor's. No
 * agent acts for a minor (the owner's decision to confirm); an account that
 * has not finished signing up has nobody to act as.
 */
export async function consentRefusalOf(request: Request): Promise<ConsentRefusal | null> {
  const account = await accountOf(request)
  if (account === null) return 'signedOut'
  const playerId = account.actor
  if (playerId === null) return 'noPlayer'
  const { result: minor } = await read((_backend, db) => {
    const player = db.get('people', playerId) ?? db.get('players', playerId)
    return player === undefined
      ? undefined
      : isMinorOn(player, Instant.parse(new Date().toISOString()))
  })
  if (minor === undefined) return 'noPlayer'
  return minor ? 'minor' : null
}

/**
 * What this app checks before the provider sees an OAuth request, by its
 * path under `/api/auth/`: an answer to send instead, or `undefined` to go
 * on. Nothing here reads a token, a code or a secret.
 */
export async function guardOauth(request: Request, path: string): Promise<Response | undefined> {
  const { method } = request
  if (path === 'oauth2/register' && method === 'POST') {
    const wait = await overCount(
      'register',
      addressKey(request),
      registrationsPerAddressHour,
      'hour',
    )
    if (wait !== null) return slowDown(wait)
    await countRegistration()
    await sweepWhenDue()
    return undefined
  }
  if (path === 'oauth2/authorize' && method === 'GET') {
    const wait = await overCount(
      'authorize',
      addressKey(request),
      authorizesPerAddressMinute,
      'minute',
    )
    if (wait !== null) return slowDown(wait)
    /*
     * RFC 8707: the token names the MCP endpoint it is for, or `/api/mcp`
     * refuses it. Without a resource the provider would issue a token that
     * works nowhere, and the client would loop through sign-in for good.
     */
    if (!new URL(request.url).searchParams.has('resource')) {
      note({ outcome: 'invalid' })
      return json(400, {
        error: 'invalid_target',
        error_description: `resource is required: the MCP endpoint's address, ending in ${mcpPath}`,
      })
    }
    await sweepWhenDue()
    return undefined
  }
  if (path === 'oauth2/token' && method === 'POST') {
    const wait = await overCount('token', addressKey(request), tokensPerAddressMinute, 'minute')
    if (wait !== null) return slowDown(wait)
    await sweepWhenDue()
    return undefined
  }
  if (path === 'oauth2/consent') {
    if (method !== 'POST' || !sameOrigin(request)) {
      note({ outcome: 'forbidden' })
      return json(403, { error: 'access_denied', code: 'forbidden' })
    }
    const refusal = await consentRefusalOf(request)
    if (refusal !== null) {
      note({ outcome: refusal === 'signedOut' ? 'unauthenticated' : 'forbidden' })
      return json(refusal === 'signedOut' ? 401 : 403, { error: 'access_denied', code: refusal })
    }
    note({ caller: 'member' })
    return undefined
  }
  return undefined
}

/** The scopes a connector is asked for when it arrives with no token. */
export const challengeScopes: readonly AgentScope[] = firstScopes

/**
 * The request the provider is given. Its authorize endpoint answers JSON
 * instead of a redirect to anything that says `sec-fetch-mode: cors`, and
 * the web app's forward is a server-side `fetch`, which always says so: a
 * person's browser arriving through the web app would get a page of JSON. A
 * `GET` of authorize is a navigation by design (a connector opens it in a
 * browser), so the header is dropped there; a page asking for JSON says so
 * with `accept`, which is kept.
 */
export function handedOn(request: Request, path: string): Request {
  if (path !== 'oauth2/authorize' || request.method !== 'GET') return request
  const headers = new Headers(request.headers)
  headers.delete('sec-fetch-mode')
  return new Request(request.url, { method: 'GET', headers, signal: request.signal })
}
