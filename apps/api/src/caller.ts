import { timingSafeEqual } from 'node:crypto'
import { isIP } from 'node:net'
import { forwardSecretHeader as forwardHeader, visitorAddressHeader as visitorHeader } from '@repo/domain/wire'

/*
 * The caller's address, decided once per request here and nowhere else. The
 * per-caller limits read it: ours (`limit.ts`) and Better Auth's (`auth.ts`,
 * through `callerHeader`). A request reaches the API in one of three ways:
 *
 * - **Through the web app** (the browser's `/api/*`, and the web app's server
 *   rendering a public page): the web app's server sends the visitor's
 *   address in `visitorHeader` beside `FORWARD_SECRET` in `forwardHeader`.
 *   Believed only with the secret: the API's own address is public, so a
 *   header anyone can send proves nothing.
 * - **Directly on Vercel** (an agent, a native app): `x-real-ip`, which
 *   Vercel's edge sets and a client cannot forge.
 * - **Anything else**: no address. Every such caller shares one count, the
 *   safe way to fail.
 */

/** The one address the API believes, set by `withCaller` on every request it handles. */
export const callerHeader = 'x-caller-address'

function same(said: string, secret: string): boolean {
  const a = Buffer.from(said)
  const b = Buffer.from(secret)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** An address, or null; an IPv4 one written as IPv6 (`::ffff:1.2.3.4`) counts as itself. */
function address(value: string | null): string | null {
  const trimmed = value?.trim() ?? ''
  const mapped = /^::ffff:(.+)$/i.exec(trimmed)?.[1]
  if (mapped !== undefined && isIP(mapped) === 4) return mapped
  return isIP(trimmed) === 0 ? null : trimmed
}

/** The caller's address as something the API trusts vouches for it, or null. */
function addressOf(request: Request): string | null {
  const secret = process.env.FORWARD_SECRET
  const said = request.headers.get(forwardHeader)
  if (secret !== undefined && secret.length >= 32 && said !== null && same(said, secret)) {
    return address(request.headers.get(visitorHeader))
  }
  if (process.env.VERCEL === '1') return address(request.headers.get('x-real-ip'))
  return null
}

/**
 * The request as the handlers see it: the forward's own headers taken off,
 * and the caller's address in `callerHeader` when it is known. Whatever a
 * client sent in these headers itself is dropped.
 */
export function withCaller(request: Request): Request {
  const known = addressOf(request)
  const headers = new Headers(request.headers)
  headers.delete(forwardHeader)
  headers.delete(visitorHeader)
  headers.delete(callerHeader)
  if (known !== null) headers.set(callerHeader, known)
  return new Request(request, { headers })
}

/** The caller's address for a count: the vouched one, else one shared bucket. */
export function callerAddress(request: Request): string {
  return request.headers.get(callerHeader) ?? 'unvouched'
}
