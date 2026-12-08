import { timingSafeEqual } from 'node:crypto'
import { isIP } from 'node:net'
import {
  forwardSecretHeader as forwardHeader,
  pageQueryHeader as pageHeader,
  visitorAddressHeader as visitorHeader,
} from '@repo/domain/wire'
import { writeLine } from './context'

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
 *
 * A forward that is not believed (the secret unset here, short, or not the
 * web app's) falls back to `x-real-ip`, the web function's own address: every
 * visitor then shares a few counts. Nothing breaks, so it is said three ways:
 * a warning in the log, `forward` in `/api/health`, and the release gate
 * (`backend.mjs health --web-commit`) that requires `vouched` there.
 */

/** The one address the API believes, set by `withCaller` on every request it handles. */
export const callerHeader = 'x-caller-address'

/** How the request came, set by `withCaller`: one of `Forward`. */
const forwardStateHeader = 'x-caller-forward'

/** Set by `withCaller` on a page query the web app vouched for (`pageHeader`). */
const pageStateHeader = 'x-caller-page'

/**
 * Whether the web app vouched for the caller: `direct` when the request did
 * not come through it, `vouched` when the secret matched and a valid address
 * came with it, `refused` when the secret did not match (or is not set here),
 * `noAddress` when it matched without an address.
 */
export type Forward = 'direct' | 'vouched' | 'refused' | 'noAddress'

const forwards: ReadonlySet<string> = new Set<Forward>([
  'direct',
  'vouched',
  'refused',
  'noAddress',
])

function isForward(value: string | null): value is Forward {
  return value !== null && forwards.has(value)
}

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

/** At most one warning a minute per instance: anyone can send a wrong secret to the API's address. */
let warnedAt = 0

function warnRefused(reason: string): void {
  const now = Date.now()
  if (now - warnedAt < 60_000) return
  warnedAt = now
  /* Never either value: only which of them is wrong. */
  writeLine({ level: 'warn', event: 'caller.forwardRefused', reason })
}

/** How the request came, and the caller's address as something the API trusts vouches for it. */
function callerOf(request: Request): { forward: Forward; address: string | null } {
  const said = request.headers.get(forwardHeader)
  const fallback = process.env.VERCEL === '1' ? address(request.headers.get('x-real-ip')) : null
  if (said === null) return { forward: 'direct', address: fallback }
  const secret = process.env.FORWARD_SECRET
  if (secret === undefined || secret.length < 32) {
    warnRefused(
      secret === undefined
        ? 'FORWARD_SECRET is not set here'
        : 'FORWARD_SECRET here is under 32 characters',
    )
    return { forward: 'refused', address: fallback }
  }
  if (!same(said, secret)) {
    warnRefused('the forward secret sent is not this FORWARD_SECRET')
    return { forward: 'refused', address: fallback }
  }
  const visitor = address(request.headers.get(visitorHeader))
  return visitor === null
    ? { forward: 'noAddress', address: fallback }
    : { forward: 'vouched', address: visitor }
}

/**
 * The request as the handlers see it: the forward's own headers taken off,
 * and in their place what was decided from them (`callerHeader`, the forward
 * state, the page mark). Whatever a client sent in these headers itself is
 * dropped.
 */
export function withCaller(request: Request): Request {
  const caller = callerOf(request)
  const page = caller.forward === 'vouched' && request.headers.get(pageHeader) === '1'
  const headers = new Headers(request.headers)
  for (const name of [
    forwardHeader,
    visitorHeader,
    pageHeader,
    callerHeader,
    forwardStateHeader,
    pageStateHeader,
  ]) {
    headers.delete(name)
  }
  if (caller.address !== null) headers.set(callerHeader, caller.address)
  headers.set(forwardStateHeader, caller.forward)
  if (page) headers.set(pageStateHeader, '1')
  return new Request(request, { headers })
}

/** The caller's address for a count: the vouched one, else one shared bucket. */
export function callerAddress(request: Request): string {
  return request.headers.get(callerHeader) ?? 'unvouched'
}

/** How the request came (`Forward`), as `withCaller` decided. */
export function forwardOf(request: Request): Forward {
  const state = request.headers.get(forwardStateHeader)
  return isForward(state) ? state : 'direct'
}

/** A named query the web app asked while rendering a page, for a visitor it vouched for. */
export function isPageQuery(request: Request): boolean {
  return request.headers.get(pageStateHeader) === '1'
}
