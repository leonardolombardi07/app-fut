import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { PersonName, Player, PlayerId, can } from '@repo/domain'
import { z } from 'zod'
import { claimPath, cookieValue, returnCookie, returnCookieGone, returnPath } from '@/lib/data/wire'
import { auth, authConfig, signInWays } from './auth'
import { currentRequest, note } from './context'
import { recordEvent } from './events'
import { Behind, ensureNotBehind } from './migrations'
import { observe } from './observe'
import { accountOf, isSecure, viewerCookieGone, viewerCookieText, type Account } from './session'
import { NotConfigured, database, text, textOrNull, type Row } from './sql'
import { execute, operate, read } from './store'

/*
 * From an account to a player. An account (`auth_user`) proves an email
 * address; everything in the app is done by a `Player`. The two meet in one
 * column, `auth_user.player_id`, written only here, in three ways:
 *
 * - **Someone new** says their name and gets a player of their own.
 * - **Someone an organizer already added** opens a claim link while signed
 *   in and takes that player: the contract's `claimProfile` then runs as
 *   them, so the claim is in the command log like any other. The link is the
 *   proof of being that person, which the contract does not have: it is made
 *   by an organizer of a group the player is in (or by the operator), its
 *   secret is kept only as a hash, it works once, and it ends after a week.
 *   Typing an address that happens to match somebody proves nothing and
 *   links nothing.
 * - **The operator moves a player to another account** (`rebind`): the way
 *   back for someone who lost their email address, and nothing an organizer
 *   can do.
 *
 * A player is made late: an account that opens a claim link before saying a
 * name never gets a second player, because merging two is not built. An
 * account that already has a player is refused a claim, and told so.
 *
 * Minors: a profile marked as a minor's cannot be claimed. Their accounts
 * and guardian links are not built (roadmap), so nobody signs in as one.
 */

const noStore = { 'cache-control': 'no-store' }

function json(status: number, body: unknown, cookies: readonly string[] = []): Response {
  const headers = new Headers({ 'content-type': 'application/json', ...noStore })
  for (const cookie of cookies) headers.append('set-cookie', cookie)
  return new Response(JSON.stringify(body), { status, headers })
}

/** Why something here was refused: a code the page has words for. */
type Refusal =
  | 'signedOut'
  | 'invalid'
  | 'forbidden'
  | 'notFound'
  /** The account already acts as a player. */
  | 'hasPlayer'
  /** The link is used, expired or not one. */
  | 'badLink'
  /** The player already belongs to an account. */
  | 'taken'
  | 'minor'

const statusOf: Record<Refusal, number> = {
  signedOut: 401,
  invalid: 400,
  forbidden: 403,
  notFound: 404,
  hasPlayer: 409,
  badLink: 410,
  taken: 409,
  minor: 403,
}

class Refused extends Error {
  constructor(readonly code: Refusal) {
    super(code)
    this.name = 'Refused'
  }
}

/** Kept for 30 days beside the request that did it: who, what, never a secret. */
async function keep(code: string, actor: string | null, detail?: unknown): Promise<void> {
  const context = currentRequest()
  await recordEvent({
    kind: 'account',
    requestId: context?.requestId ?? null,
    traceId: context?.traceId ?? null,
    actor,
    clientId: context?.clientId ?? null,
    route: context?.route ?? null,
    command: null,
    commandId: null,
    status: 200,
    code,
    message: null,
    detail,
  })
}

function hashOf(secret: string): string {
  return createHash('sha256').update(secret).digest('hex')
}

/** How long a claim link works. */
const claimDays = 7

/**
 * A new claim link for a player, as a path. Shown once: only its hash is
 * kept. Making one ends the links made for that player before it.
 */
export async function createClaim(
  playerId: string,
  madeBy: string,
  kind: 'claim' | 'rebind',
): Promise<{ path: string; expiresAt: string }> {
  const secret = randomBytes(32).toString('base64url')
  const [made] = await database().transaction(async (tx) => {
    await tx.query('DELETE FROM auth_claims WHERE player_id = $1 AND used_at IS NULL', [playerId])
    return await tx.query(
      `INSERT INTO auth_claims (token_hash, player_id, made_by, kind, expires_at)
       VALUES ($1, $2, $3, $4, now() + make_interval(days => $5::integer))
       RETURNING expires_at`,
      [hashOf(secret), playerId, madeBy, kind, claimDays],
    )
  })
  const expires = made?.expires_at
  return {
    /* The secret is the fragment: it reaches the page, and no server's log on the way. */
    path: `${claimPath}#${secret}`,
    expiresAt: (expires instanceof Date ? expires : new Date(String(expires))).toISOString(),
  }
}

/** Whether a player already belongs to an account. */
export async function accountOfPlayer(playerId: string): Promise<boolean> {
  const rows = await database().query('SELECT 1 FROM auth_user WHERE player_id = $1', [playerId])
  return rows.length > 0
}

/** An organizer asks for a claim link for someone they added. */
async function claimLinkFor(actor: string, playerId: string): Promise<Response> {
  const { result } = await read((_backend, db): Refusal | 'ok' => {
    const id = PlayerId.safeParse(playerId)
    const player = id.success ? db.get('players', id.data) : undefined
    if (!player) return 'notFound'
    const memberships = db.rows('memberships')
    const theirs = new Set(
      memberships.filter((row) => row.playerId === player.id).map((row) => row.groupId),
    )
    const organizes = memberships.some(
      (row) => row.playerId === actor && theirs.has(row.groupId) && can(row.role, 'roster.edit'),
    )
    /* The same answer as for someone who is not there: an outsider learns nothing. */
    if (!organizes) return 'notFound'
    if (player.ageBand === 'teen') return 'minor'
    return player.account.kind === 'guest' ? 'ok' : 'taken'
  })
  if (result !== 'ok') throw new Refused(result)
  if (await accountOfPlayer(playerId)) throw new Refused('taken')
  const link = await createClaim(playerId, actor, 'claim')
  await keep('claimLinkMade', actor, { playerId })
  return json(200, link)
}

type Claim = { playerId: string; kind: string }

function claimOf(record: Row | undefined): Claim | null {
  return record ? { playerId: text(record, 'player_id'), kind: text(record, 'kind') } : null
}

/** What a claim link shows before it is used: the name on the profile, to recognise it by. */
async function claimPreview(account: Account, secret: string): Promise<Response> {
  const [record] = await database().query(
    `SELECT player_id, kind FROM auth_claims
     WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()`,
    [hashOf(secret)],
  )
  const claim = claimOf(record)
  if (claim === null) throw new Refused('badLink')
  if (account.playerId === claim.playerId) return json(200, { state: 'yours' })
  if (account.playerId !== null) throw new Refused('hasPlayer')
  const { result: player } = await read((_backend, db) => {
    const id = PlayerId.safeParse(claim.playerId)
    return id.success ? db.get('players', id.data) : undefined
  })
  if (!player) throw new Refused('badLink')
  return json(200, {
    state: 'open',
    firstName: player.firstName,
    lastName: player.lastName ?? null,
    nickname: player.nickname ?? null,
  })
}

/** Use a claim link: the account becomes that player, once and for good. */
async function useClaim(account: Account, secret: string, request: Request): Promise<Response> {
  const claim = await database().transaction(async (tx) => {
    const used = claimOf(
      (
        await tx.query(
          `UPDATE auth_claims SET used_at = now(), used_by = $2
           WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
           RETURNING player_id, kind`,
          [hashOf(secret), account.userId],
        )
      )[0],
    )
    if (used === null) throw new Refused('badLink')
    /* Read again, locked: two links opened at once must not both pass. */
    const [mine] = await tx.query('SELECT player_id FROM auth_user WHERE id = $1 FOR UPDATE', [
      account.userId,
    ])
    if (!mine) throw new Refused('signedOut')
    /* Thrown, so the link is not spent on an account that cannot take it. */
    if (textOrNull(mine, 'player_id') !== null) throw new Refused('hasPlayer')
    if (used.kind === 'rebind') {
      /* The account that had this player loses it, and every session it had. */
      const before = await tx.query(
        'UPDATE auth_user SET player_id = NULL WHERE player_id = $1 RETURNING id',
        [used.playerId],
      )
      for (const record of before) {
        await tx.query('DELETE FROM auth_session WHERE user_id = $1', [text(record, 'id')])
      }
    } else {
      const taken = await tx.query('SELECT 1 FROM auth_user WHERE player_id = $1', [used.playerId])
      if (taken.length > 0) throw new Refused('taken')
    }
    await tx.query('UPDATE auth_user SET player_id = $2 WHERE id = $1', [
      account.userId,
      used.playerId,
    ])
    return used
  })
  note({ actor: claim.playerId })
  /* The contract's own claim, as that player: in the command log, and told to every open page. */
  const commandId = randomUUID()
  const claimed = await execute(
    'claimProfile',
    { commandId, input: { playerId: claim.playerId } },
    claim.playerId,
    null,
    commandId,
  )
  await keep(claim.kind === 'rebind' ? 'rebound' : 'claimed', claim.playerId, {
    command: claimed.status,
  })
  return json(200, { playerId: claim.playerId, next: nextOf(request) }, [
    viewerCookieText(claim.playerId, isSecure(request)),
    returnCookieGone,
  ])
}

/** Where to go once the account has a player: the page asked for, else the app. */
function nextOf(request: Request): string {
  const asked = returnPath(cookieValue(request.headers.get('cookie') ?? '', returnCookie))
  /* A claim link was where they were going only until it was used. */
  return asked === undefined || asked.startsWith(claimPath) ? '/app' : asked
}

const NewProfile = z.object({ firstName: PersonName, lastName: PersonName.optional() })

/** Someone new says their name: a player of their own. */
async function createProfile(account: Account, body: unknown, request: Request): Promise<Response> {
  if (account.playerId !== null) throw new Refused('hasPlayer')
  const input = NewProfile.safeParse(body)
  if (!input.success) throw new Refused('invalid')
  const player = Player.parse({
    id: randomUUID(),
    ...input.data,
    /* They sign in, so the profile is theirs: nobody has to claim it. */
    account: { kind: 'claimed', identityVerified: false },
    /* Nothing here asks an age: a minor's account is not built (roadmap). */
    ageBand: 'adult',
  })
  /* The account first: two requests at once leave one player, not two. */
  const bound = await database().query(
    'UPDATE auth_user SET player_id = $2 WHERE id = $1 AND player_id IS NULL RETURNING id',
    [account.userId, player.id],
  )
  if (bound.length === 0) throw new Refused('hasPlayer')
  try {
    await operate((db) => {
      db.put('players', player)
      return ['players']
    })
  } catch (error) {
    /* No player was stored: the account goes back to having none. */
    await database().query(
      'UPDATE auth_user SET player_id = NULL WHERE id = $1 AND player_id = $2',
      [account.userId, player.id],
    )
    throw error
  }
  note({ actor: player.id })
  await keep('playerCreated', player.id)
  return json(200, { playerId: player.id, next: nextOf(request) }, [
    viewerCookieText(player.id, isSecure(request)),
    returnCookieGone,
  ])
}

/** Systems and browsers by a word their `User-Agent` carries, the first that matches. */
const systems = [
  ['iPhone', 'iOS'],
  ['iPad', 'iOS'],
  ['Android', 'Android'],
  ['Windows', 'Windows'],
  ['Mac OS X', 'macOS'],
  ['Linux', 'Linux'],
] as const
const browsers = [
  ['Edg/', 'Edge'],
  ['Firefox/', 'Firefox'],
  ['Chrome/', 'Chrome'],
  ['Safari/', 'Safari'],
] as const

/** A browser and a system, as their makers write them, from a `User-Agent`. Either may be unknown. */
function deviceOf(userAgent: string | null): { browser: string | null; system: string | null } {
  const agent = userAgent ?? ''
  return {
    browser: browsers.find(([word]) => agent.includes(word))?.[1] ?? null,
    system: systems.find(([word]) => agent.includes(word))?.[1] ?? null,
  }
}

/** The account's sessions: by id, never by token. */
async function listSessions(account: Account): Promise<Response> {
  const records = await database().query(
    `SELECT id, created_at, user_agent FROM auth_session
     WHERE user_id = $1 AND expires_at > now() ORDER BY created_at DESC LIMIT 50`,
    [account.userId],
  )
  return json(200, {
    sessions: records.map((record) => {
      const started = record.created_at
      return {
        id: text(record, 'id'),
        current: text(record, 'id') === account.sessionId,
        startedAt: (started instanceof Date ? started : new Date(String(started))).toISOString(),
        ...deviceOf(textOrNull(record, 'user_agent')),
      }
    }),
  })
}

const ClaimLink = z.object({ playerId: z.string().min(1).max(100) })
const ClaimSecret = z.object({ token: z.string().min(20).max(200) })

async function bodyOf(request: Request): Promise<unknown> {
  try {
    return await request.json()
  } catch {
    return undefined
  }
}

/** A write must come from this site's own pages: the cookie alone is not enough. */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')
  const expected = authConfig()?.url
  return origin !== null && expected !== undefined && origin === new URL(expected).origin
}

async function answer(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const [action = '', id] = url.pathname.replace(/^\/api\/account\//, '').split('/')
  const { method } = request
  const signedIn = authConfig() === null ? null : await accountOf(request)
  note({ actor: signedIn?.playerId ?? null, caller: signedIn === null ? 'anonymous' : 'member' })

  if (action === 'state' && method === 'GET') {
    /* What `/entrar` draws, and where this browser stands: one read for the page. */
    return json(200, {
      ways: signInWays(),
      account:
        signedIn === null
          ? null
          : { playerId: signedIn.playerId, name: signedIn.name.slice(0, 80) },
    })
  }

  if (method !== 'GET' && !sameOrigin(request)) throw new Refused('forbidden')
  if (signedIn === null) throw new Refused('signedOut')

  if (action === 'profile' && method === 'POST') {
    return await createProfile(signedIn, await bodyOf(request), request)
  }

  if (action === 'claim-links' && method === 'POST') {
    if (signedIn.playerId === null) throw new Refused('forbidden')
    const input = ClaimLink.safeParse(await bodyOf(request))
    if (!input.success) throw new Refused('invalid')
    return await claimLinkFor(signedIn.playerId, input.data.playerId)
  }

  if (action === 'claim' && (method === 'POST' || method === 'PUT')) {
    /* The secret comes in the body, never in an address: `POST` looks, `PUT` takes. */
    const input = ClaimSecret.safeParse(await bodyOf(request))
    if (!input.success) throw new Refused('badLink')
    return method === 'POST'
      ? await claimPreview(signedIn, input.data.token)
      : await useClaim(signedIn, input.data.token, request)
  }

  if (action === 'sessions' && id === undefined && method === 'GET') {
    return await listSessions(signedIn)
  }

  if (action === 'sessions' && id !== undefined && method === 'DELETE') {
    /* `others`: every session but this one. Else one, by id, and only the account's own. */
    const ended =
      id === 'others'
        ? await database().query(
            'DELETE FROM auth_session WHERE user_id = $1 AND id <> $2 RETURNING id',
            [signedIn.userId, signedIn.sessionId],
          )
        : await database().query(
            'DELETE FROM auth_session WHERE user_id = $1 AND id = $2 RETURNING id',
            [signedIn.userId, decodeURIComponent(id)],
          )
    await keep('sessionsEnded', signedIn.playerId, { count: ended.length })
    return json(200, { ended: ended.length })
  }

  throw new Refused('notFound')
}

/** `/api/account/**`, observed. Never throws. */
export function handleAccount(request: Request): Promise<Response> {
  return observe(request, async () => {
    try {
      database()
      await ensureNotBehind()
      return await answer(request)
    } catch (error) {
      if (error instanceof Refused) {
        note({ outcome: error.code === 'signedOut' ? 'unauthenticated' : 'forbidden' })
        return json(statusOf[error.code], { error: { code: error.code } })
      }
      if (error instanceof Behind) {
        note({ outcome: 'behind' })
        return json(503, { error: { code: 'behind' } })
      }
      if (error instanceof NotConfigured) {
        note({ outcome: 'unavailable' })
        return json(503, { error: { code: 'unavailable' } })
      }
      note({ error })
      return json(500, { failed: true })
    }
  })
}

/**
 * Where a sign-in ends (`/entrar/pronto`): the session exists by now, so the
 * page is told who is looking and sent on: back to what was asked for, to
 * the app, or, for an account with no player yet, to its claim link or to
 * say a name.
 */
export function handleLanding(request: Request): Promise<Response> {
  return observe(request, async () => {
    const headers = new Headers({ ...noStore })
    const account = await accountOf(request)
    if (account === null) {
      note({ caller: 'anonymous', outcome: 'unauthenticated' })
      headers.set('location', '/entrar?error=session')
      return new Response(null, { status: 302, headers })
    }
    note({ caller: 'member', actor: account.playerId })
    const asked = returnPath(cookieValue(request.headers.get('cookie') ?? '', returnCookie))
    if (account.playerId === null) {
      /* Kept: the page after the name, or the claim, still needs to know where they were going. */
      headers.set('location', asked?.startsWith(claimPath) === true ? asked : '/entrar/perfil')
      return new Response(null, { status: 302, headers })
    }
    headers.append('set-cookie', viewerCookieText(account.playerId, isSecure(request)))
    /* Used once: the next sign-in goes to the app. */
    headers.append('set-cookie', returnCookieGone)
    headers.set('location', asked ?? '/app')
    return new Response(null, { status: 302, headers })
  })
}

/**
 * Signing out (`/sair`): the session ends on the server, so its cookie is
 * worth nothing anywhere, and both cookies leave this browser.
 */
export function handleSignOut(request: Request): Promise<Response> {
  return observe(request, async () => {
    const headers = new Headers({ ...noStore, location: '/' })
    if (request.headers.get('sec-fetch-site') === 'cross-site') {
      /* Another site may not sign people out by linking here. */
      note({ outcome: 'forbidden' })
      headers.set('location', '/entrar')
      return new Response(null, { status: 302, headers })
    }
    headers.append('set-cookie', viewerCookieGone)
    const instance = auth()
    if (instance !== null) {
      try {
        const account = await accountOf(request)
        note({
          caller: account === null ? 'anonymous' : 'member',
          actor: account?.playerId ?? null,
        })
        const ended = await instance.api.signOut({ headers: request.headers, returnHeaders: true })
        for (const cookie of ended.headers.getSetCookie()) headers.append('set-cookie', cookie)
      } catch (error) {
        /* Still signed out of this browser; written down with the request. */
        note({ error })
      }
    }
    return new Response(null, { status: 302, headers })
  })
}
