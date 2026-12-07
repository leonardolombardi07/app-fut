import { requestIdHeader } from '@repo/domain'
import {
  changeSeqHeader,
  clientHeader,
  cookieValue,
  publicCompetitionHeader,
  returnCookieText,
  returnPath,
  viewerCookie,
} from './wire'

/*
 * How the page talks to the real API (a build with `VITE_PROTOTYPE=0`): who it
 * says it is, what a visitor is looking at, and how far its picture of the
 * store goes. The prototype uses none of it.
 */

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

/** The championship a public page is about: the address in `/c/{address}`. */
function publicAddress(): string | undefined {
  const [, address] = /^\/c\/([^/]+)/.exec(window.location.pathname) ?? []
  return address === undefined ? undefined : decodeURIComponent(address)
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
 * Move the cursor to where the feed's answer ends. Refused when a list lowered
 * it while the feed was being asked: that answer skipped what the list missed,
 * so the feed is asked again from the lower point.
 */
export function moveCursor(askedSince: number, answeredUpTo: number): boolean {
  if (cursor !== askedSince) return false
  cursor = answeredUpTo
  return true
}

/**
 * The server no longer knows this session (or there never was one). The
 * viewer cookie goes, or `/app` and the sign-in page would send the person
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
  if (back !== undefined) document.cookie = returnCookieText(back)
  window.location.replace('/entrar')
}

/** The page's client id, for its error reports: a beacon carries no headers. */
export function currentClientId(): string {
  return thisClient()
}

let lastRequest: string | undefined

/**
 * The id of the last request this page made to the API, as the server
 * answered it. Only for error reports, to place them beside the API's logs: a
 * failure carries its own request's id, since the feed's polling moves this on.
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

/** `fetch` for the real API's paths. Every request goes with an id of its own. */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  const requestId = crypto.randomUUID()
  headers.set(requestIdHeader, requestId)
  headers.set(clientHeader, thisClient())
  if (!signedIn()) {
    const address = publicAddress()
    if (address !== undefined) headers.set(publicCompetitionHeader, address)
  }
  lastRequest = requestId
  let response: Response
  try {
    response = await fetch(path, { ...init, headers, credentials: 'same-origin' })
  } catch (error) {
    throw new Unanswered(error, requestId)
  }
  lastRequest = response.headers.get(requestIdHeader) ?? requestId
  if ((init.method ?? 'GET') === 'GET') {
    if (response.status === 401) sessionLost()
    const seq = response.headers.get(changeSeqHeader)
    if (response.ok && seq !== null) lowerCursor(Number(seq))
  }
  return response
}
