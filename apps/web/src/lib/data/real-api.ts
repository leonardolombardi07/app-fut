import {
  changeSeqHeader,
  clientHeader,
  cookieValue,
  publicCompetitionHeader,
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
  if (pathname !== '/entrar') window.location.replace('/entrar')
}

/** `fetch` for the real API's paths. */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set(clientHeader, thisClient())
  if (!signedIn()) {
    const address = publicAddress()
    if (address !== undefined) headers.set(publicCompetitionHeader, address)
  }
  const response = await fetch(path, { ...init, headers, credentials: 'same-origin' })
  if ((init.method ?? 'GET') === 'GET') {
    if (response.status === 401) sessionLost()
    const seq = response.headers.get(changeSeqHeader)
    if (response.ok && seq !== null) lowerCursor(Number(seq))
  }
  return response
}
