/*
 * What the web client and the API agree on beside the contract: the viewer's
 * cookie, three headers, the change feed's path and the sign-in pages. A
 * subpath of its own (`@repo/domain/wire`) with no imports, so the web app's
 * first script takes it without the rest of the domain.
 */

/** Who is signed in, as a player id the page can read. Says nothing to the server. */
export const viewerCookie = 'viewer'

/** One id per open page, so the change feed leaves out what that page wrote itself. */
export const clientHeader = 'x-client-id'

/** The championship a visitor without a session is looking at: its id or its address. */
export const publicCompetitionHeader = 'x-public-competition'

/**
 * On `/changes` and `/signals`: the championship page this page is on (its
 * id or its address), whose public channel it hears too, signed out or not
 * (E1). A parameter and not the header above, which builds from before the
 * public channel send as well: they would not read a channel they do not know.
 */
export const publicChannelParam = 'public'

/**
 * On `/changes`: which keys the client's feed parses. Absent (version 1, a
 * build from before the `public:` and `calls:` heads): the subjects and
 * `cups:` only. This build sends `feedVersion`.
 */
export const feedVersionParam = 'feed'
export const feedVersion = 2

/** On every list: how far the store had got when it was read. */
export const changeSeqHeader = 'x-change-seq'

/**
 * Sent by the web app's server on what it passes to the API: `FORWARD_SECRET`,
 * and with it the visitor's address, which the API believes only beside the
 * secret (`caller.ts` in `apps/api`).
 */
export const forwardSecretHeader = 'x-forward-secret'
export const visitorAddressHeader = 'x-visitor-address'

/**
 * Sent by the web app's server on the named queries it asks while rendering
 * a page (a link preview, the share picture), never on what it passes on
 * for a browser. Believed only beside the secret: those queries count on a
 * budget of their own, since a chat app's crawler renders many pages from
 * few addresses.
 */
export const pageQueryHeader = 'x-page-query'

/**
 * Beside a named answer's `ETag`: the subjects (and heads) the answer was read
 * from, comma-separated, so a device asks it again when one of them moves
 * (docs/design/data-loading.md section 17) without knowing the query. `*`:
 * too many to name; ask again when anything moves.
 */
export const readsHeader = 'x-reads'

/** The longest list `readsHeader` carries; a reader in many groups past it is told `*`. */
const readsLimit = 2048

export function readsValue(keys: readonly string[]): string {
  const value = keys.join(',')
  return value.length > readsLimit ? '*' : value
}

/** What `readsHeader` says: the subjects, `everything`, or nothing (an untagged answer, an older API). */
export function readsOf(value: string | null): readonly string[] | 'everything' | undefined {
  if (value === null || value === '') return undefined
  if (value === '*') return 'everything'
  return value.split(',')
}

/** `GET`, with `since`: which resources changed after that point. */
export const changesPath = '/api/v1/changes'

/** The page where people sign in. */
export const signInPath = '/entrar'

/** Where the link in an email lands: a page with one button. Its secret is the fragment. */
export const confirmPath = '/entrar/confirmar'

/** Where a sign-in ends on the server: it names the viewer and sends the person on. */
export const landingPath = '/entrar/pronto'

/** Where an account without a player says its name. */
export const profilePath = '/entrar/perfil'

/** Where a claim link lands: `/entrar/vincular#{secret}`. */
export const claimPath = '/entrar/vincular'

/**
 * Where to go once signed in: the page someone asked for while signed out,
 * kept for a quarter of an hour. Read on the server through `returnPath` only.
 */
export const returnCookie = 'return-to'
export const returnSeconds = 900

/**
 * A path to send someone back to after sign-in: one on this site, and
 * nothing else. It starts with exactly one `/` (so never `//host` or a
 * scheme), holds only characters an address of ours is made of (no
 * backslash, no control character, no space), and is not a server path or
 * the sign-in pages themselves, except a claim link, which is where a person
 * who was handed one is going.
 */
export function returnPath(value: string | undefined): string | undefined {
  if (value === undefined || value.length > 512) return undefined
  if (!/^\/[A-Za-z0-9\-._~!$&'()*+,;=:@%/?#]*$/.test(value) || value.startsWith('//')) {
    return undefined
  }
  const [path = ''] = value.split(/[?#]/)
  if (path === claimPath) return value
  const first = path.split('/')[1] ?? ''
  return first === 'api' || first === 'entrar' || first === 'sair' ? undefined : value
}

/**
 * The part of a return path that may travel with an emailed sign-in link, to
 * be set on whichever browser opens it (C27.19): the one who asks for a link
 * need not be the one who opens it. So only addresses that are themselves
 * links people hand each other (an invite, a public championship, a public
 * profile), as a path alone: sending someone there by email gives the asker
 * nothing a plain link would not. Never a claim link, a consent page or a
 * screen of the app, and never a query or a fragment, which may act on arrival.
 */
export function travelPath(value: string | undefined): string | undefined {
  const back = returnPath(value)
  if (back === undefined) return undefined
  const [path = ''] = back.split(/[?#]/)
  return /^\/(?:i|c|p)\/[A-Za-z0-9\-._~]+$/.test(path) ? path : undefined
}

/**
 * `Set-Cookie` (or `document.cookie`) text that remembers where to come back
 * to. `secure`: the page is on https.
 */
export function returnCookieText(path: string, secure: boolean): string {
  return `${returnCookie}=${encodeURIComponent(path)}; Path=/; Max-Age=${String(returnSeconds)}; SameSite=Lax${secure ? '; Secure' : ''}`
}

/** The same, forgetting it. */
export const returnCookieGone = `${returnCookie}=; Path=/; Max-Age=0; SameSite=Lax`

/** The value of a cookie in a `Cookie` header or in `document.cookie`. */
export function cookieValue(cookies: string, name: string): string | undefined {
  for (const part of cookies.split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name) return decodeURIComponent(rest.join('='))
  }
  return undefined
}
