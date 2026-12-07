import { createHash, randomBytes } from 'node:crypto'
import { cookieValue, sessionCookie, viewerCookie } from '@/lib/data/wire'
import { database, text } from './sql'

/*
 * Sessions for the first real deployment: the operator makes a sign-in link
 * for a person, and opening it puts an opaque token in an HTTP-only cookie.
 * The token is the session; only its hash is stored. Replaced by the auth
 * adapter of architecture.md section 14 (phone code, guests that claim).
 */

function hashOf(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** A new sign-in secret for a player. Shown once: only its hash is kept. */
export async function createSignIn(playerId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url')
  await database().query('INSERT INTO store_sessions (token_hash, player_id) VALUES ($1, $2)', [
    hashOf(token),
    playerId,
  ])
  return token
}

/** How long an instance trusts what it last read about a token. */
const rememberFor = 60_000
const remembered = new Map<string, { playerId: string | null; until: number }>()

/** Whose session a token is, if it is one. */
export async function playerOf(token: string): Promise<string | null> {
  const hash = hashOf(token)
  const known = remembered.get(hash)
  if (known && known.until > Date.now()) return known.playerId
  const [record] = await database().query(
    'SELECT player_id FROM store_sessions WHERE token_hash = $1',
    [hash],
  )
  const playerId = record ? text(record, 'player_id') : null
  remembered.set(hash, { playerId, until: Date.now() + rememberFor })
  return playerId
}

/** The signed-in player of a request, from its session cookie alone. */
export async function actorOf(request: Request): Promise<string | null> {
  const token = cookieValue(request.headers.get('cookie') ?? '', sessionCookie)
  return token === undefined ? null : await playerOf(token)
}

const oneYear = 60 * 60 * 24 * 365

/** The two cookies of a session, as `Set-Cookie` values. */
export function sessionCookies(token: string, playerId: string, secure: boolean): string[] {
  const shared = `Path=/; Max-Age=${String(oneYear)}; SameSite=Lax${secure ? '; Secure' : ''}`
  return [
    `${sessionCookie}=${encodeURIComponent(token)}; HttpOnly; ${shared}`,
    `${viewerCookie}=${encodeURIComponent(playerId)}; ${shared}`,
  ]
}

/** Whether the request reached the server over HTTPS, behind a proxy or not. */
export function isSecure(request: Request): boolean {
  const forwarded = request.headers.get('x-forwarded-proto')
  return forwarded === null ? new URL(request.url).protocol === 'https:' : forwarded === 'https'
}
