import { viewerCookie } from '@repo/domain/wire'
import { auth } from './auth'
import { note } from './context'

/*
 * Who a request is made by. The session is Better Auth's (`auth.ts`): an
 * HTTP-only cookie whose token is looked up in `auth_session` on every
 * request, so a session that was ended (`/sair`, or from another device)
 * stops working at once, on every instance. Nothing is remembered between
 * requests for that reason, but for the change feed's poll, which carries no
 * rows (`feedActorOf`).
 *
 * `actorOf` is the one seam the rest of the server asks: the account's Person
 * once it has one (docs/design/person-player.md, from P2), else its player
 * id, or `null` for nobody. An account that has not yet named or claimed a
 * player (`account.ts`) is nobody to the API. The commands and queries
 * resolve either to a group's Player through `@repo/mocks` `standing.ts`.
 */

/** A signed-in account, as the server sees it. Never leaves the server whole. */
export type Account = {
  userId: string
  sessionId: string
  /** The player this account acts as, once it has one (today's shape). */
  playerId: string | null
  /** Its Person, once P2 has made one (`auth_user.person_id`). */
  personId: string | null
  /** Who it acts as: the Person when there is one, else the player. */
  actor: string | null
  /** What the provider called the person, if it said. Only ever offered back to them. */
  name: string
  /** The address the account proves. Shown to its owner alone, never logged. */
  email: string
}

/**
 * The account a request is signed in to. Better Auth reads it from the
 * request's headers: today the session cookie of a browser on the web app's
 * origin; a native app or an agent will send a bearer token instead (Better
 * Auth's `bearer` plugin, or an OAuth access token), read here too, so the
 * cookie is never the only way the caller is known.
 */
export async function accountOf(request: Request): Promise<Account | null> {
  const instance = auth()
  if (instance === null) return null
  /* Not refreshed here: the cookie that would have to follow cannot be set from this seam. */
  const found = await instance.api.getSession({
    headers: request.headers,
    query: { disableRefresh: true },
  })
  if (found === null) return null
  /* Every signed-in request passes here: its error report says which account it was. */
  note({ account: found.user.id })
  const playerId = idOrNull(found.user.playerId)
  const personId = idOrNull(found.user.personId)
  return {
    userId: found.user.id,
    sessionId: found.session.id,
    playerId,
    personId,
    actor: personId ?? playerId,
    name: found.user.name,
    email: found.user.email,
  }
}

function idOrNull(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null
}

/** Who a request acts as, from its headers (`accountOf`): a Person's or a player's id. */
export async function actorOf(request: Request): Promise<string | null> {
  return (await accountOf(request))?.actor ?? null
}

/**
 * How long the change feed may go on trusting a session it looked up. The
 * feed is asked every second and a half by every open page, and it answers
 * only the names of resources that changed, never rows: a session ended
 * meanwhile goes on hearing names for this long at most, while every other
 * request looks the session up again (`actorOf`).
 */
const feedSessionFor = 30_000
/** Sessions kept per instance; past it the oldest goes first. */
const feedSessionsKept = 2_000
const feedSessions = new Map<string, { actor: string | null; until: number }>()

/** The cookies' digest: the token itself is never kept in memory as a key. */
async function cookieKey(cookie: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cookie))
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/**
 * `actorOf` for the change feed's poll (data-loading.md section 7, "a cached
 * session lookup"): the same answer, remembered for `feedSessionFor` per
 * cookie on this instance, so a page left open does not read `auth_session`
 * forty times a minute.
 */
export async function feedActorOf(request: Request): Promise<string | null> {
  const cookie = request.headers.get('cookie')
  if (cookie === null || cookie === '') return await actorOf(request)
  const key = await cookieKey(cookie)
  const now = Date.now()
  const known = feedSessions.get(key)
  if (known !== undefined && known.until > now) return known.actor
  const actor = await actorOf(request)
  feedSessions.delete(key)
  if (feedSessions.size >= feedSessionsKept) {
    const oldest = feedSessions.keys().next()
    if (oldest.done !== true) feedSessions.delete(oldest.value)
  }
  feedSessions.set(key, { actor, until: now + feedSessionFor })
  return actor
}

const oneYear = 60 * 60 * 24 * 365

/**
 * The cookie the page reads to know who is looking: a player id, which says
 * nothing to the server. Outlives the session on purpose: the first refused
 * request clears it (`real-api.ts`).
 */
export function viewerCookieText(playerId: string, secure: boolean): string {
  return `${viewerCookie}=${encodeURIComponent(playerId)}; Path=/; Max-Age=${String(oneYear)}; SameSite=Lax${secure ? '; Secure' : ''}`
}

/** The same cookie, taken away. */
export const viewerCookieGone = `${viewerCookie}=; Path=/; Max-Age=0; SameSite=Lax`

/**
 * Better Auth's session cookies, taken away by hand: for when it cannot be
 * asked to (its sign-out failed). Both names, with and without the prefix
 * `https` adds.
 */
export function sessionCookiesGone(request: Request): string[] {
  const secure = isSecure(request)
  return ['session_token', 'session_data'].flatMap((name) => [
    `better-auth.${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
    ...(secure
      ? [`__Secure-better-auth.${name}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`]
      : []),
  ])
}

/** Whether the request reached the server over HTTPS, behind a proxy or not. */
export function isSecure(request: Request): boolean {
  const forwarded = request.headers.get('x-forwarded-proto')
  return forwarded === null ? new URL(request.url).protocol === 'https:' : forwarded === 'https'
}
