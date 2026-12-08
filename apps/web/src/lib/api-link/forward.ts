import { randomUUID } from 'node:crypto'
import { requestIdHeader } from '@repo/domain'
import { forwardSecretHeader, pageQueryHeader, visitorAddressHeader } from '@repo/domain/wire'
import { buildCommit } from '@/lib/build'
import { logLine, reasonOf } from './log'

/*
 * The web app's one way to the API (`apps/api`), for its server only: route
 * files import it on demand, so none of it reaches the browser. The API is
 * at `API_URL`; the browser never learns that address and keeps calling its
 * own origin, so cookies stay first-party and there is no CORS.
 *
 * What it adds, the same for a forwarded request and for the server's own
 * calls (`ask.ts`):
 * - `FORWARD_SECRET` and the visitor's address beside it: the API believes
 *   the address only with the secret (`caller.ts` there), for its limits.
 * - `x-forwarded-host` and `x-forwarded-proto`: the address people used, so
 *   cookies are `Secure` on https.
 * - On a preview, the API preview's protection bypass (`API_BYPASS_SECRET`).
 */

/** Taken off what is passed on: about one connection, not the request, or ours to set. */
const hopByHop = new Set([
  'connection',
  'keep-alive',
  'transfer-encoding',
  'te',
  'trailer',
  'upgrade',
  'proxy-authorization',
  'proxy-connection',
  'host',
  'content-length',
  forwardSecretHeader,
  visitorAddressHeader,
  pageQueryHeader,
])

/** The API refuses a shorter secret (`caller.ts` there), and with it every visitor's own count. */
const secretAtLeast = 32

/**
 * How long the API has to start answering: until its headers come. The body
 * after that (a change feed held open, an MCP stream, an export) has no
 * limit here; it ends with the visitor's request or the function's own.
 */
const headersWithin = 15_000
/** With a body to send first: an upload on a slow phone. */
const headersWithinAfterBody = 120_000

function env(name: string): string | undefined {
  const value = process.env[name]
  return value === undefined || value === '' ? undefined : value
}

/** The API's address, or null when this deployment has none (the prototype). */
export function apiUrl(): string | null {
  return env('API_URL') ?? null
}

function unavailable(message: string, requestId: string): Response {
  return new Response(JSON.stringify({ error: { code: 'unavailable', message, requestId } }), {
    status: 503,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
      [requestIdHeader]: requestId,
    },
  })
}

/** At most one line a minute per instance: it is about the deployment, not the request. */
let shortSecretSaidAt = 0

/** `FORWARD_SECRET` when it is one the API can believe; a shorter one is not sent, and said. */
function forwardSecret(): string | undefined {
  const secret = env('FORWARD_SECRET')
  if (secret === undefined || secret.length >= secretAtLeast) return secret
  const now = Date.now()
  if (now - shortSecretSaidAt >= 60_000) {
    shortSecretSaidAt = now
    logLine({
      level: 'error',
      event: 'forward.secretRefused',
      message: `FORWARD_SECRET is under ${String(secretAtLeast)} characters: not sent, so the API counts every visitor together`,
    })
  }
  return undefined
}

/**
 * The headers a request to the API carries: the visitor's own (all but the
 * hop-by-hop ones, or only those named in `only`), and what this side adds.
 */
export function linkHeaders(
  request: Request,
  visitor: string | undefined,
  only?: ReadonlySet<string>,
): Headers {
  const headers = new Headers()
  for (const [name, value] of request.headers) {
    if (hopByHop.has(name) || (only !== undefined && !only.has(name))) continue
    headers.append(name, value)
  }
  const url = new URL(request.url)
  headers.set('x-forwarded-host', url.host)
  headers.set(
    'x-forwarded-proto',
    request.headers.get('x-forwarded-proto') ?? url.protocol.replace(':', ''),
  )
  /* Not compressed: Node's fetch would unpack the body and leave the header saying it is packed. */
  headers.set('accept-encoding', 'identity')
  const secret = forwardSecret()
  if (secret !== undefined) {
    headers.set(forwardSecretHeader, secret)
    if (visitor !== undefined) headers.set(visitorAddressHeader, visitor)
  }
  const bypass = env('API_BYPASS_SECRET')
  if (bypass !== undefined) headers.set('x-vercel-protection-bypass', bypass)
  return headers
}

/** Response headers that are about the hop to the API, not the answer. */
const dropped = ['connection', 'keep-alive', 'transfer-encoding', 'content-encoding']

/**
 * Pass a request on to the API at `path` (with the request's own query),
 * and its answer back as it came: status, redirects (never followed), every
 * `Set-Cookie`, the body as a stream either way (uploads, ranges). The
 * answer also says which build of the web app passed it on (`x-web-commit`).
 *
 * The visitor leaving ends the call to the API too. One that cannot be
 * reached, or does not start answering in time, is a 503 with the request id
 * and one line in the log.
 */
export async function forward(
  request: Request,
  path: string,
  visitor: string | undefined,
): Promise<Response> {
  const started = performance.now()
  const headers = linkHeaders(request, visitor)
  /* One id from here on, so the 503 below and the API's own line can be found together. */
  const requestId = headers.get(requestIdHeader) ?? randomUUID()
  headers.set(requestIdHeader, requestId)
  const base = apiUrl()
  if (base === null) return unavailable('This deployment has no API (API_URL)', requestId)
  const target = new URL(path + new URL(request.url).search, base)
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD' && request.body !== null
  const late = new AbortController()
  const timer = setTimeout(
    () => {
      late.abort()
    },
    hasBody ? headersWithinAfterBody : headersWithin,
  )
  let response: Response
  try {
    response = await fetch(target, {
      method: request.method,
      headers,
      redirect: 'manual',
      signal: AbortSignal.any([request.signal, late.signal]),
      ...(hasBody ? { body: request.body, duplex: 'half' } : {}),
    })
  } catch (error) {
    /* Nobody is waiting for the answer: not the API's failure, and nothing to log. */
    if (request.signal.aborted) return new Response(null, { status: 499 })
    logLine({
      level: 'error',
      event: 'forward.failed',
      method: request.method,
      path,
      requestId,
      reason: late.signal.aborted
        ? `no answer within ${String(hasBody ? headersWithinAfterBody : headersWithin)} ms`
        : reasonOf(error),
      ms: Math.round(performance.now() - started),
    })
    return unavailable('The API did not answer', requestId)
  } finally {
    clearTimeout(timer)
  }
  const out = new Headers(response.headers)
  /* A body Node's fetch unpacked no longer has the length the API said. */
  if (out.has('content-encoding')) out.delete('content-length')
  for (const name of dropped) out.delete(name)
  out.set('x-web-commit', buildCommit)
  if (!out.has(requestIdHeader)) out.set(requestIdHeader, requestId)
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: out,
  })
}
