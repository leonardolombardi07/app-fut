import { requestIdHeader } from '@repo/domain'
import { forwardSecretHeader, visitorAddressHeader } from '@repo/domain/wire'
import { buildCommit } from '@/lib/build'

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

/** Taken off what is passed on: about one connection, not the request. */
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
])

function env(name: string): string | undefined {
  const value = process.env[name]
  return value === undefined || value === '' ? undefined : value
}

/** The API's address, or null when this deployment has none (the prototype). */
export function apiUrl(): string | null {
  return env('API_URL') ?? null
}

function unavailable(message: string): Response {
  return new Response(JSON.stringify({ error: { code: 'unavailable', message } }), {
    status: 503,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })
}

/** The headers every request to the API carries, beside what was asked. */
export function linkHeaders(request: Request, visitor: string | undefined): Headers {
  const headers = new Headers()
  for (const [name, value] of request.headers) {
    if (!hopByHop.has(name)) headers.append(name, value)
  }
  const url = new URL(request.url)
  headers.set('x-forwarded-host', url.host)
  headers.set(
    'x-forwarded-proto',
    request.headers.get('x-forwarded-proto') ?? url.protocol.replace(':', ''),
  )
  /* Not compressed: Node's fetch would unpack the body and leave the header saying it is packed. */
  headers.set('accept-encoding', 'identity')
  const secret = env('FORWARD_SECRET')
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
 */
export async function forward(
  request: Request,
  path: string,
  visitor: string | undefined,
): Promise<Response> {
  const base = apiUrl()
  if (base === null) return unavailable('This deployment has no API (API_URL)')
  const target = new URL(path + new URL(request.url).search, base)
  const headers = linkHeaders(request, visitor)
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD' && request.body !== null
  let response: Response
  try {
    response = await fetch(target, {
      method: request.method,
      headers,
      redirect: 'manual',
      ...(hasBody ? { body: request.body, duplex: 'half' } : {}),
    })
  } catch {
    return unavailable('The API did not answer')
  }
  const out = new Headers(response.headers)
  /* A body Node's fetch unpacked no longer has the length the API said. */
  if (out.has('content-encoding')) out.delete('content-length')
  for (const name of dropped) out.delete(name)
  out.set('x-web-commit', buildCommit)
  if (!out.has(requestIdHeader)) {
    const sent = headers.get(requestIdHeader)
    if (sent !== null) out.set(requestIdHeader, sent)
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: out,
  })
}
