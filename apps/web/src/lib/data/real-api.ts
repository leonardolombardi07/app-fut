import { apiPaths, requestIdHeader } from '@repo/domain'
import {
  changeSeqHeader,
  clientHeader,
  cookieValue,
  publicChannelParam,
  publicCompetitionHeader,
  returnCookieText,
  returnPath,
  viewerCookie,
} from '@repo/domain/wire'

/* The real API only (`VITE_PROTOTYPE=0`): the prototype uses none of it. */

let clientId: string | undefined

/** One id per page load: the change feed leaves out what this page wrote itself. */
function thisClient(): string {
  clientId ??= crypto.randomUUID()
  return clientId
}

/** Whether this browser holds a session, as far as the page can tell. */
export function signedIn(): boolean {
  return cookieValue(document.cookie, viewerCookie) !== undefined
}

/** The championship page this page is on (`/c/$address`), if it is one. */
export function publicAddress(): string | undefined {
  const [, address] = /^\/c\/([^/]+)/.exec(window.location.pathname) ?? []
  return address === undefined ? undefined : decodeURIComponent(address)
}

/**
 * `?public=<address>` on a public championship's page: the feed and the
 * signals add its public channel (E1), signed out or not.
 */
export function publicChannelQuery(separator: '?' | '&'): string {
  const address = publicAddress()
  return address === undefined
    ? ''
    : `${separator}${publicChannelParam}=${encodeURIComponent(address)}`
}

/*
 * The change cursor: every change after it is still to be heard of. A list's
 * answer says how far the store had got when it was read, and the lowest of
 * those wins, also once polling began: a list that was read early and arrives
 * late must not hide what changed after it. Only the feed's answer moves the
 * cursor forward.
 */
let cursor: number | undefined

export function changeCursor(): number | undefined {
  return cursor
}

function lowerCursor(seq: number): void {
  if (Number.isSafeInteger(seq) && (cursor === undefined || seq < cursor)) cursor = seq
}

/**
 * Refused when a list lowered the cursor while the feed was being asked: that
 * answer skipped what the list missed, so the feed is asked again from the lower point.
 */
export function moveCursor(askedSince: number, answeredUpTo: number): boolean {
  if (cursor !== askedSince) return false
  cursor = answeredUpTo
  return true
}

/**
 * The viewer cookie goes, or `/app` and the sign-in page would send the person
 * back and forth; a public championship is then read again as a visitor.
 */
function sessionLost(): void {
  const had = signedIn()
  document.cookie = `${viewerCookie}=; Path=/; Max-Age=0; SameSite=Lax`
  const { pathname } = window.location
  if (pathname.startsWith('/c/')) {
    if (had) window.location.reload()
    return
  }
  if (pathname === '/entrar') return
  /* Back here once signed in again (`/entrar/pronto` reads it). */
  const back = returnPath(`${pathname}${window.location.search}`)
  if (back !== undefined)
    document.cookie = returnCookieText(back, window.location.protocol === 'https:')
  window.location.replace('/entrar')
}

/** The page's client id, for its error reports: a beacon carries no headers. */
export function currentClientId(): string {
  return thisClient()
}

let lastRequest: string | undefined

/**
 * Only for error reports, to place them beside the API's logs: a failure
 * carries its own request's id, since the feed's polling moves this on.
 */
export function lastRequestId(): string | undefined {
  return lastRequest
}

/** A request that got no answer, with the id it was sent under: the server may have logged it. */
class Unanswered extends Error {
  constructor(
    cause: unknown,
    readonly requestId: string,
  ) {
    super(cause instanceof Error ? cause.message : 'Network error', { cause })
    this.name = cause instanceof Error ? cause.name : 'Unanswered'
  }
}

/**
 * Whether a request reads: a list, a page or a file (`GET`), a subject or a
 * named query (a `POST` that writes nothing). A 401 on any of them means the
 * session is gone, or there never was one: sign in and come back here. A
 * write's 401 is not: the outbox keeps it for after, a form says so where it
 * was sent, and leaving the page would lose what was typed.
 */
function isRead(path: string, method: string): boolean {
  if (method === 'GET' || method === 'HEAD') return true
  if (method !== 'POST') return false
  const { pathname } = new URL(path, window.location.origin)
  return pathname === apiPaths.subjects || pathname.startsWith(apiPaths.query(''))
}

/** `fetch` for the real API's paths. */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  const requestId = crypto.randomUUID()
  headers.set(requestIdHeader, requestId)
  headers.set(clientHeader, thisClient())
  /* Signed in or not: the API adds what a visitor reads there to a member's own rows. */
  const address = publicAddress()
  if (address !== undefined) headers.set(publicCompetitionHeader, address)
  lastRequest = requestId
  let response: Response
  try {
    response = await fetch(path, { ...init, headers, credentials: 'same-origin' })
  } catch (error) {
    throw new Unanswered(error, requestId)
  }
  lastRequest = response.headers.get(requestIdHeader) ?? requestId
  if (response.status === 401 && isRead(path, init.method ?? 'GET')) sessionLost()
  /*
   * A list, a subjects answer (a POST) or a named query says how far the store
   * had got; a query's "not modified" too, since what the page kept is as
   * current as that.
   */
  const seq = response.headers.get(changeSeqHeader)
  if ((response.ok || response.status === 304) && seq !== null) lowerCursor(Number(seq))
  return response
}
