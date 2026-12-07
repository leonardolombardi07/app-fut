/*
 * What the web client and the real API agree on beside the contract: the
 * session's cookies, three headers and the change feed's path. Kept in a file
 * of its own, with no imports, so the server and the first script can both
 * take it.
 */

/** The session itself. HTTP only: the page never reads it. */
export const sessionCookie = 'session'

/** Who is signed in, as a player id the page can read. Says nothing to the server. */
export const viewerCookie = 'viewer'

/** One id per open page, so the change feed leaves out what that page wrote itself. */
export const clientHeader = 'x-client-id'

/** The championship a visitor without a session is looking at: its id or its address. */
export const publicCompetitionHeader = 'x-public-competition'

/** On every list: how far the store had got when it was read. */
export const changeSeqHeader = 'x-change-seq'

/** `GET`, with `since`: which resources changed after that point. */
export const changesPath = '/api/v1/changes'

/** Where a sign-in link lands: `/entrar/{token}`. */
export const signInPath = '/entrar'

/**
 * Where to go once signed in: a pelada's address opened signed out, kept for
 * a quarter of an hour. Read by `/entrar/{token}` through `returnPath` only.
 */
export const returnCookie = 'return-to'
export const returnSeconds = 900

/** A path to send someone back to after sign-in: only a pelada's address on this site. */
export function returnPath(value: string | undefined): string | undefined {
  return value !== undefined && /^\/p\/[a-z0-9-]{1,64}$/i.test(value) ? value : undefined
}

/** The value of a cookie in a `Cookie` header or in `document.cookie`. */
export function cookieValue(cookies: string, name: string): string | undefined {
  for (const part of cookies.split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name) return decodeURIComponent(rest.join('='))
  }
  return undefined
}
