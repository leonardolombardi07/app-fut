import { createHash, randomBytes, randomUUID } from 'node:crypto'
import {
  BirthDate,
  PersonId,
  PersonName,
  Person,
  type Player,
  PlayerId,
  can,
  Instant,
  isMinorOn,
  signUpAgeOf,
  GroupId,
  type Membership,
  erasureDueAt,
  idErased,
  mayAskErasure,
} from '@repo/domain'
import { actorFrom, linkOfferOf, membershipsOf, standingIn, type Db } from '@repo/mocks'
import { z } from 'zod'
import {
  claimPath,
  cookieValue,
  erasurePath,
  landingPath,
  returnCookie,
  returnCookieGone,
  returnCookieText,
  returnPath,
  signInPath,
} from '@repo/domain/wire'
import { auth, authConfig, signInWays } from './auth'
import { recordStep, returnStep } from './auth-http'
import { currentRequest, note } from './context'
import { newEntityId } from './entity-id'
import { cancelledJustNow, erasureFactsOf, erasuresOffered } from './erasure'
import { recordEvent } from './events'
import { limitedAnswer, overLimit } from './limit'
import { mayFoundGroup, signUpWay } from './invite'
import { Behind, ensureNotBehind } from './migrations'
import { observe } from './observe'
import { consentRefusalOf } from './oauth-http'
import {
  accountOf,
  isSecure,
  sessionCookiesGone,
  viewerCookieGone,
  viewerCookieText,
  type Account,
} from './session'
import { NotConfigured, database, text, textOrNull, type Queryable, type Row } from './sql'
import { execute, operate, read } from './store'
import { readOwnRows } from './subjects'

/*
 * From an account to a Person. An account (`auth_user`) proves an email
 * address; everything in the app is done by a Person, through their Player
 * in each group. The two meet in one column, `auth_user.person_id`, written
 * only here (never `player_id`, the old shape's, since P3c; P3d drops it:
 * docs/design/person-player.md, section 6.3), in three ways:
 *
 * - **Someone new** says their name and gets a player of their own.
 * - **Someone an organizer already added** opens a claim link while signed
 *   in and takes that player: the contract's `claimProfile` then runs as
 *   them, so the claim is in the command log like any other. The link is the
 *   proof of being that person, which the contract does not have: it is made
 *   by an organizer of the player's home group (`homeGroups`) or by the
 *   operator, its secret is kept only as a hash, it works once, it ends after
 *   a week, and the profile is checked again when it is used.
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
 * Minors: a minor's profile (`isMinorOn`) cannot be claimed, since their
 * accounts and guardian links are not built. Age is ignored (C24.2), so
 * nobody is one: any age claims and signs in.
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
  /** Sign-up is by invitation here (`invite.ts`): a claim link is the way in. */
  | 'inviteOnly'
  /** Asking to be erased needs a sign-in in the last ten minutes: sign in again. */
  | 'stale'
  /** The only organizer of a group asks to be erased: hand it over or delete it first. */
  | 'soleOrganizer'
  /** The store failed or was busy, not refused: the same link works again. */
  | 'unavailable'

const statusOf: Record<Refusal, number> = {
  signedOut: 401,
  invalid: 400,
  forbidden: 403,
  notFound: 404,
  hasPlayer: 409,
  badLink: 410,
  taken: 409,
  minor: 403,
  inviteOnly: 403,
  stale: 403,
  soleOrganizer: 409,
  unavailable: 503,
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

/**
 * Whether a player already belongs to an account: by the player's id, or
 * (from P2, docs/design/person-player.md) by the Person it is linked to.
 */
export async function accountOfPlayer(playerId: string): Promise<boolean> {
  const { result: personId } = await read((_backend, db) => {
    const id = PlayerId.safeParse(playerId)
    return id.success ? (db.get('players', id.data)?.personId ?? null) : null
  })
  const rows = await database().query(
    /* A claimed player's Person took its id (`claimProfile`, the fold): either names it. */
    'SELECT 1 FROM auth_user WHERE person_id = $1 OR ($2::text IS NOT NULL AND person_id = $2)',
    [playerId, personId],
  )
  return rows.length > 0
}

/** Whether an account already acts as someone: its Person. */
function hasPlayer(account: Pick<Account, 'personId'>): boolean {
  return account.personId !== null
}

/**
 * The groups that stand for a guest: those of their first membership (the
 * earliest `joinedAt`; several only on a tie). That is the group that made
 * the profile, or the one they have been in longest. A group anyone can
 * found and add an existing guest to later never qualifies, so nobody earns
 * the right to hand out someone's profile by acts they can take alone.
 */
function homeGroups(memberships: readonly Membership[], playerId: string): Set<string> {
  const theirs = memberships.filter((row) => row.playerId === playerId)
  const first = Math.min(...theirs.map((row) => Date.parse(row.joinedAt)))
  return new Set(
    theirs.filter((row) => Date.parse(row.joinedAt) === first).map((row) => row.groupId),
  )
}

/** Why a player cannot be claimed now, or `null`: asked when a link is made and again when used. */
function unclaimable(
  db: Db,
  player: Player,
  claim: Pick<Claim, 'kind' | 'madeBy'>,
): Refusal | null {
  /* A minor (`isMinorOn`, nobody while age is ignored) does not sign in: guardian links are not built. */
  if (isMinorOn(player, Instant.parse(new Date().toISOString()))) return 'minor'
  /*
   * An organizer hands out only a guest's profile: no Person behind it. The
   * operator may also hand out one a Person stands behind that no account has
   * yet (the sample data's, one moved by hand): whether an account has it is
   * checked in the database.
   */
  if (claim.kind === 'claim' && claim.madeBy !== 'operator' && player.personId !== undefined) {
    return 'taken'
  }
  /* Held for a person whose erasure waits: a cancel gives it back to them (C27.14). */
  if (player.erasureHold !== undefined) return 'taken'
  /* An erased person's id (`idErased`): the group offers the Player instead. */
  if (idErased(db.rows('playerLinks'), player.id)) return 'taken'
  return null
}

/** Whether a player may be claimed through a link of this kind, read from the store. */
export async function claimableNow(claim: Claim): Promise<Refusal | null> {
  const { result } = await read((_backend, db) => {
    const id = PlayerId.safeParse(claim.playerId)
    const player = id.success ? db.get('players', id.data) : undefined
    return player === undefined ? 'notFound' : unclaimable(db, player, claim)
  })
  return result
}

/** An organizer of the guest's home group asks for a claim link for them. */
async function claimLinkFor(actor: string, playerId: string): Promise<Response> {
  const { result } = await read((_backend, db): Refusal | 'ok' => {
    const id = PlayerId.safeParse(playerId)
    const player = id.success ? db.get('players', id.data) : undefined
    if (!player) return 'notFound'
    const home = homeGroups(membershipsOf(db), player.id)
    /* The organizer may act as their Person (P2): their standing in each home group decides. */
    const me = actorFrom(db, actor)
    const organizes =
      me !== undefined &&
      [...home].some((groupId) => {
        const standing = standingIn(db, GroupId.parse(groupId), me)
        return standing !== 'outsider' && can(standing, 'roster.edit')
      })
    /* The same answer as for someone who is not there: an outsider learns nothing. */
    if (!organizes) return 'notFound'
    return unclaimable(db, player, { kind: 'claim', madeBy: actor }) ?? 'ok'
  })
  if (result !== 'ok') throw new Refused(result)
  if (await accountOfPlayer(playerId)) throw new Refused('taken')
  const link = await createClaim(playerId, actor, 'claim')
  await keep('claimLinkMade', actor, { playerId })
  return json(200, link)
}

type Claim = { playerId: string; kind: string; madeBy: string }

function claimOf(record: Row | undefined): Claim | null {
  return record
    ? {
        playerId: text(record, 'player_id'),
        kind: text(record, 'kind'),
        madeBy: text(record, 'made_by'),
      }
    : null
}

/** What a claim link shows before it is used: the name on the profile, to recognise it by. */
async function claimPreview(account: Account, secret: string): Promise<Response> {
  const [record] = await database().query(
    `SELECT player_id, kind, made_by FROM auth_claims
     WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()`,
    [hashOf(secret)],
  )
  const claim = claimOf(record)
  if (claim === null) throw new Refused('badLink')
  const { result: looked } = await read((_backend, db) => {
    const id = PlayerId.safeParse(claim.playerId)
    const player = id.success ? db.get('players', id.data) : undefined
    return { player, refusal: player === undefined ? null : unclaimable(db, player, claim) }
  })
  const player = looked.player
  /* Theirs: the player their Person took the id of, or one linked to their Person. */
  if (
    account.personId !== null &&
    (account.personId === claim.playerId || player?.personId === account.personId)
  ) {
    return json(200, { state: 'yours' })
  }
  if (hasPlayer(account)) throw new Refused('hasPlayer')
  if (!player) throw new Refused('badLink')
  if (looked.refusal !== null) throw new Refused(looked.refusal)
  /*
   * What the person takes with it, served as the invitation's `linkOffer`
   * serves it (owner's decision 4, 2026-12-12): the group, the name it uses,
   * the days and the balance. None for a profile in no group.
   */
  const { result: offer } = await read((_backend, db) => linkOfferOf(db, new Date(), player.id))
  return json(200, {
    state: 'open',
    firstName: player.firstName,
    lastName: player.lastName ?? null,
    nickname: player.nickname ?? null,
    offer: offer ?? null,
  })
}

/** Use a claim link: the account becomes that player, once and for good. */
async function useClaim(account: Account, secret: string, request: Request): Promise<Response> {
  /*
   * The profile is checked again before the link is spent: it may have been
   * marked a minor's, or claimed, since the link was made.
   */
  const [pending] = await database().query(
    `SELECT player_id, kind, made_by FROM auth_claims
     WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()`,
    [hashOf(secret)],
  )
  const waiting = claimOf(pending)
  if (waiting === null) throw new Refused('badLink')
  const refusal = await claimableNow(waiting)
  if (refusal !== null) throw new Refused(refusal)
  /* The Person the profile is linked to, if any (P2's shape): it moves with the player. */
  const { result: personId } = await read((_backend, db) => {
    const id = PlayerId.safeParse(waiting.playerId)
    return id.success ? (db.get('players', id.data)?.personId ?? null) : null
  })
  const claim = await database().transaction(async (tx) => {
    const used = claimOf(
      (
        await tx.query(
          `UPDATE auth_claims SET used_at = now(), used_by = $2
           WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
           RETURNING player_id, kind, made_by`,
          [hashOf(secret), account.userId],
        )
      )[0],
    )
    if (used === null) throw new Refused('badLink')
    /* Read again, locked: two links opened at once must not both pass. */
    const [mine] = await tx.query('SELECT person_id FROM auth_user WHERE id = $1 FOR UPDATE', [
      account.userId,
    ])
    if (!mine) throw new Refused('signedOut')
    /* Thrown, so the link is not spent on an account that cannot take it. */
    if (textOrNull(mine, 'person_id') !== null) {
      throw new Refused('hasPlayer')
    }
    if (used.kind === 'rebind') {
      /* The account that had this player loses it, and every session it had. */
      /*
       * Its Person goes with it (a P2 row read back by this build): the
       * account that had either loses both, and the new one is given both.
       */
      const before = await tx.query(
        `UPDATE auth_user SET person_id = NULL
         WHERE person_id = $1 OR ($2::text IS NOT NULL AND person_id = $2)
         RETURNING id`,
        [used.playerId, personId],
      )
      for (const record of before) {
        const userId = text(record, 'id')
        await tx.query('DELETE FROM auth_session WHERE user_id = $1', [userId])
        /* Its assistants were allowed for that player: they go with it (`oauth.ts`). */
        await endAgentGrants(tx, userId)
      }
    } else {
      const taken = await tx.query(
        'SELECT 1 FROM auth_user WHERE person_id = $1 OR ($2::text IS NOT NULL AND person_id = $2)',
        [used.playerId, personId],
      )
      if (taken.length > 0) throw new Refused('taken')
    }
    /* A claim starts a Person with the Player's id (`claimProfile`), unless one is linked already. */
    await tx.query('UPDATE auth_user SET person_id = $2 WHERE id = $1', [
      account.userId,
      personId ?? used.playerId,
    ])
    return used
  })
  note({ actor: claim.playerId })
  /* The contract's own claim, as that player: in the command log, and told to every open page. */
  const commandId = randomUUID()
  const person = personId ?? claim.playerId
  let claimed: { status: number } | undefined
  try {
    claimed = await execute(
      'claimProfile',
      { commandId, input: { playerId: claim.playerId } },
      claim.playerId,
      null,
      commandId,
      /* Claimed from the app's own page, with the session cookie. */
      { kind: 'web' },
    )
  } catch (error) {
    /* A rebind's move above is whole without it, as it always was. */
    if (claim.kind === 'rebind') throw error
    /* Answered as "try again" below, and still reported as the failure it is. */
    note({ error })
  }
  /*
   * Only a claim is undone, before anything else is written. A rebind moved an
   * existing Person to this account, and the store's claim of a Person whose
   * same-id Player is unlinked answers a conflict that does not make the move
   * wrong.
   */
  const undone =
    claim.kind === 'claim' && !storedAnswer(claimed) && !(await linkedNow(claim.playerId, person))
      ? await undoClaim(account, secret, person, claimed)
      : null
  await keep(claim.kind === 'rebind' ? 'rebound' : 'claimed', claim.playerId, {
    command: claimed?.status ?? 'failed',
    ...(undone === null ? {} : { undone }),
  })
  if (undone === 'spent') throw new Refused('taken')
  if (undone === 'given back') throw new Refused('unavailable')
  return json(200, { playerId: claim.playerId, next: nextOf(request) }, [
    viewerCookieText(claim.playerId, isSecure(request)),
    returnCookieGone,
  ])
}

/**
 * A claim the store did not take, undone: the account must not stay bound to
 * an id no Person of its has, or the daily run could take it for an erased
 * person's. A refusal (the profile changed since the check) spends the link;
 * a failure, a timeout or a limit refuses nothing, so the link is given back
 * with the unbinding, in one transaction, and the same link works again.
 */
async function undoClaim(
  account: Account,
  secret: string,
  person: string,
  claimed: { status: number } | undefined,
): Promise<'spent' | 'given back'> {
  const unbind = 'UPDATE auth_user SET person_id = NULL WHERE id = $1 AND person_id = $2'
  if (claimed !== undefined && refusedAnswer(claimed.status)) {
    await database().query(unbind, [account.userId, person])
    return 'spent'
  }
  await database().transaction(async (tx) => {
    await tx.query(unbind, [account.userId, person])
    await tx.query(
      `UPDATE auth_claims SET used_at = NULL, used_by = NULL
       WHERE token_hash = $1 AND used_by = $2`,
      [hashOf(secret), account.userId],
    )
  })
  return 'given back'
}

/** The store took the command: written, or nothing to write. */
function storedAnswer(answer: { status: number } | undefined): boolean {
  return answer !== undefined && (answer.status === 200 || answer.status === 204)
}

/** A refusal of the command itself, not a failure, a timeout or a limit to wait out. */
function refusedAnswer(status: number): boolean {
  return status >= 400 && status < 500 && status !== 408 && status !== 429
}

/**
 * Whether the claim is in the store after all (its answer was lost): the
 * Player linked to the Person of that id, or, for a profile in no group, the
 * Person standing in its place. Unknown counts as not.
 */
async function linkedNow(playerId: string, personId: string): Promise<boolean> {
  try {
    const { result } = await read((_backend, db) => {
      const id = PlayerId.safeParse(playerId)
      const person = PersonId.safeParse(personId)
      if (!id.success || !person.success || db.get('people', person.data) === undefined)
        return false
      const player = db.get('players', id.data)
      return player === undefined || player.personId === person.data
    })
    return result
  } catch {
    return false
  }
}

/** Where to go once the account has a player: the page asked for, else the app. */
function nextOf(request: Request): string {
  const asked = returnPath(cookieValue(request.headers.get('cookie') ?? '', returnCookie))
  /* A claim link was where they were going only until it was used. */
  return asked === undefined || asked.startsWith(claimPath) ? '/app' : asked
}

const NewProfile = z.object({
  firstName: PersonName,
  lastName: PersonName.optional(),
  /* The whole day, as a date input gives it. */
  birthDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .pipe(BirthDate),
})

/**
 * Someone new says their name and birth date: a Person of their own (P2), with
 * the date kept and the age band it records (`signUpAgeOf`). They have a
 * Player only in a group they come into. Any age signs up: age is ignored
 * (C24.2). The Person's id is its account's actor (`auth_user.person_id`).
 */
async function createProfile(account: Account, body: unknown, request: Request): Promise<Response> {
  if (hasPlayer(account)) throw new Refused('hasPlayer')
  if (signUpWay() === 'invite') throw new Refused('inviteOnly')
  const input = NewProfile.safeParse(body)
  if (!input.success) throw new Refused('invalid')
  const { birthDate, ...name } = input.data
  const age = signUpAgeOf(birthDate, Instant.parse(new Date().toISOString()))
  if (age === 'implausible') throw new Refused('invalid')
  const person = Person.parse({
    id: newEntityId(),
    ...name,
    identityVerified: false,
    ageBand: age,
    birthDate,
  })
  const player = { id: person.id }
  /* The account first: two requests at once leave one player, not two. */
  const bound = await database().query(
    `UPDATE auth_user SET person_id = $2
     WHERE id = $1 AND person_id IS NULL RETURNING id`,
    [account.userId, player.id],
  )
  if (bound.length === 0) throw new Refused('hasPlayer')
  try {
    await operate((db) => {
      db.put('people', person)
      return ['people']
    })
  } catch (error) {
    /* No player was stored: the account goes back to having none. */
    await database().query(
      'UPDATE auth_user SET person_id = NULL WHERE id = $1 AND person_id = $2',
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
/** The devices this account is signed in on, newest first. */
async function sessionsOf(account: Account) {
  const records = await database().query(
    `SELECT id, created_at, user_agent FROM auth_session
     WHERE user_id = $1 AND expires_at > now() ORDER BY created_at DESC LIMIT 50`,
    [account.userId],
  )
  return records.map((record) => {
    const started = record.created_at
    return {
      id: text(record, 'id'),
      current: text(record, 'id') === account.sessionId,
      startedAt: (started instanceof Date ? started : new Date(String(started))).toISOString(),
      ...deviceOf(textOrNull(record, 'user_agent')),
    }
  })
}

async function listSessions(account: Account): Promise<Response> {
  return json(200, { sessions: await sessionsOf(account) })
}

/** The host a client is known by, when its id is a metadata document's address: vouched for by that host. */
function verifiedHostOf(clientId: string): string | null {
  return clientId.startsWith('https://') && URL.canParse(clientId) ? new URL(clientId).host : null
}

/** The host of the first address a client sends people back to: what the consent page names. */
function returnHostOf(redirects: unknown): string | null {
  const list: unknown = typeof redirects === 'string' ? JSON.parse(redirects) : redirects
  const first: unknown = Array.isArray(list) ? list[0] : undefined
  return typeof first === 'string' && URL.canParse(first) ? new URL(first).host : null
}

function scopesOf(value: unknown): string[] {
  const list: unknown = typeof value === 'string' ? JSON.parse(value) : value
  return Array.isArray(list)
    ? list.filter((scope): scope is string => typeof scope === 'string')
    : []
}

function isoOf(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString()
  return typeof value === 'string' || typeof value === 'number'
    ? new Date(value).toISOString()
    : null
}

/**
 * The agents this account allowed (`oauth.ts`): each grant with the client
 * it went to, what it may do, and when it last got a token. By the grant's
 * id, never a token.
 */
/** The agents this account let act for it, newest first. */
async function agentsOf(account: Account) {
  /* The last token from either table: spent access tokens are swept a day after they expire (`oauth-http.ts`). */
  const records = await database().query(
    `SELECT g.id, g.client_id, g.scopes, g.created_at, c.name, c.redirect_uris,
            GREATEST(
              (SELECT max(a.created_at) FROM auth_oauth_access_token a
               WHERE a.client_id = g.client_id AND a.user_id = g.user_id),
              (SELECT max(r.created_at) FROM auth_oauth_refresh_token r
               WHERE r.client_id = g.client_id AND r.user_id = g.user_id)) AS last_token_at
     FROM auth_oauth_consent g JOIN auth_oauth_client c ON c.client_id = g.client_id
     WHERE g.user_id = $1 ORDER BY g.created_at DESC LIMIT 50`,
    [account.userId],
  )
  return records.map((record) => {
    const clientId = text(record, 'client_id')
    return {
      id: text(record, 'id'),
      name: (textOrNull(record, 'name') ?? '').slice(0, 80),
      verifiedHost: verifiedHostOf(clientId),
      returnHost: returnHostOf(record.redirect_uris),
      scopes: scopesOf(record.scopes),
      since: isoOf(record.created_at),
      lastTokenAt: isoOf(record.last_token_at),
    }
  })
}

async function listAgents(account: Account): Promise<Response> {
  return json(200, { agents: await agentsOf(account) })
}

/**
 * Everything the app keeps about the person signed in, in one file (LGPD
 * access, C29.5): the account (its address, ways in, devices and agents,
 * never a token or a session's id), their own rows and the rows about them
 * in each group, as the app sends them to them (`ownRows`), and the commands
 * they sent, by name and time only: a command's words may name others. Reads
 * only.
 */
async function ownData(account: Account): Promise<Response> {
  const [user] = await database().query('SELECT created_at FROM auth_user WHERE id = $1', [
    account.userId,
  ])
  const ways = await database().query(
    'SELECT provider_id, created_at FROM auth_account WHERE user_id = $1 ORDER BY created_at',
    [account.userId],
  )
  const own = account.actor === null ? null : await readOwnRows(account.actor)
  const commands =
    own === null
      ? []
      : await database().query(
          `SELECT name, at FROM store_commands
            WHERE actor IN (SELECT jsonb_array_elements_text($1::jsonb)) ORDER BY seq`,
          [JSON.stringify(own.selves)],
        )
  const createdAt = user === undefined ? null : isoOf(user.created_at)
  const at = new Date()
  const file = {
    kind: 'ownData',
    version: 1,
    at: at.toISOString(),
    account: {
      email: account.email,
      name: account.name,
      createdAt,
      /*
       * An emailed link keeps no row of its own (only a provider does): the
       * address is a way in from the account's first day.
       */
      waysIn: [
        ...(account.email === '' ? [] : [{ provider: 'email', since: createdAt }]),
        ...ways.map((way) => ({
          provider: text(way, 'provider_id'),
          since: isoOf(way.created_at),
        })),
      ],
      /* Without their ids: a session's would let whoever holds the file end it. */
      devices: (await sessionsOf(account)).map((session) => ({
        current: session.current,
        startedAt: session.startedAt,
        browser: session.browser,
        system: session.system,
      })),
      agents: (await agentsOf(account)).map((agent) => ({
        name: agent.name,
        verifiedHost: agent.verifiedHost,
        returnHost: agent.returnHost,
        scopes: agent.scopes,
        since: agent.since,
        lastTokenAt: agent.lastTokenAt,
      })),
    },
    ...(own === null ? { theirs: {}, groups: [], championships: {} } : own.rows),
    commands: commands.map((command) => ({ name: text(command, 'name'), at: isoOf(command.at) })),
  }
  return new Response(JSON.stringify(file, null, 2), {
    status: 200,
    headers: {
      'content-type': 'application/json',
      ...noStore,
      'content-disposition': `attachment; filename="${ownDataFileName(at)}"`,
    },
  })
}

/** The file's name: the day it was read. */
function ownDataFileName(at: Date): string {
  return `meus-dados-${at.toISOString().slice(0, 10)}.json`
}

/**
 * Take a grant back: the consent goes, and every token the client holds for
 * this account with it, so the next call is refused and the client has to
 * ask again, through the consent page.
 */
async function revokeAgent(account: Account, id: string): Promise<Response> {
  const removed = await database().transaction(async (tx) => {
    const [grant] = await tx.query(
      'DELETE FROM auth_oauth_consent WHERE id = $1 AND user_id = $2 RETURNING client_id',
      [id, account.userId],
    )
    if (grant === undefined) return null
    const clientId = text(grant, 'client_id')
    await tx.query('DELETE FROM auth_oauth_access_token WHERE user_id = $1 AND client_id = $2', [
      account.userId,
      clientId,
    ])
    await tx.query('DELETE FROM auth_oauth_refresh_token WHERE user_id = $1 AND client_id = $2', [
      account.userId,
      clientId,
    ])
    return clientId
  })
  if (removed === null) throw new Refused('notFound')
  await keep('agentRevoked', account.actor, {
    client: verifiedHostOf(removed) ?? removed.slice(0, 8),
  })
  return json(200, { revoked: true })
}

const AgentRequest = z.object({
  client_id: z.string().min(1).max(500),
  redirect_uri: z.string().min(1).max(2000),
})

/**
 * What the consent page shows before the person decides: who is asking (the
 * name the client gives itself, the host that vouches for it when its id is
 * a metadata document's address, and the host it will send them back to,
 * only if that address is one the client registered), and whether this
 * account may grant anything at all. The provider checks all of it again
 * when they say yes.
 */
async function agentRequest(request: Request, url: URL): Promise<Response> {
  const input = AgentRequest.safeParse(Object.fromEntries(url.searchParams))
  if (!input.success) throw new Refused('invalid')
  const [client] = await database().query(
    `SELECT name, redirect_uris, disabled FROM auth_oauth_client WHERE client_id = $1`,
    [input.data.client_id],
  )
  if (client === undefined || client.disabled === true) throw new Refused('notFound')
  const registered = scopesOf(client.redirect_uris)
  const asked = input.data.redirect_uri
  const returnHost =
    registered.includes(asked) || registered.some((uri) => sameLoopback(uri, asked))
      ? URL.canParse(asked)
        ? new URL(asked).host
        : null
      : null
  if (returnHost === null) throw new Refused('notFound')
  /* What this person already let the client do: a request for more is a step-up, asked for a call that needs it. */
  const account = await accountOf(request)
  const [consent] =
    account === null
      ? []
      : await database().query(
          `SELECT scopes FROM auth_oauth_consent WHERE user_id = $1 AND client_id = $2 LIMIT 1`,
          [account.userId, input.data.client_id],
        )
  return json(200, {
    name: (textOrNull(client, 'name') ?? '').slice(0, 80),
    verifiedHost: verifiedHostOf(input.data.client_id),
    returnHost,
    refusal: await consentRefusalOf(request),
    granted: consent === undefined ? [] : scopesOf(consent.scopes),
  })
}

/** A loopback address registered for a native client matches on any port (RFC 8252). */
function sameLoopback(registered: string, asked: string): boolean {
  if (!URL.canParse(registered) || !URL.canParse(asked)) return false
  const a = new URL(registered)
  const b = new URL(asked)
  const loopback = ['localhost', '127.0.0.1', '[::1]']
  return (
    a.protocol === 'http:' &&
    b.protocol === 'http:' &&
    loopback.includes(a.hostname) &&
    a.hostname === b.hostname &&
    a.pathname === b.pathname
  )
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
  return origin !== null && (authConfig()?.trustedOrigins.includes(origin) ?? false)
}

/**
 * Spend an emailed link: only the confirm page does this, by a `POST` whose
 * origin was checked above. Better Auth's own `GET` for it is shut
 * (`auth.ts`), so no other site can send a visitor to it and sign them in to
 * an account of its choosing. The session's cookie comes back with the answer,
 * and the page goes where it says.
 */
async function verifyLink(secret: string, request: Request): Promise<Response> {
  const instance = auth()
  if (instance === null) throw new Refused('notFound')
  const response = await instance.api.magicLinkVerify({
    query: {
      token: secret,
      callbackURL: landingPath,
      newUserCallbackURL: landingPath,
      errorCallbackURL: '/entrar?erro=link',
    },
    headers: request.headers,
    asResponse: true,
  })
  await recordStep(returnStep('email', response), response.status)
  const location = response.headers.get('location')
  const next = location === null ? '/entrar?erro=link' : new URL(location, 'http://local')
  const cookies = response.headers.getSetCookie()
  return json(
    200,
    { next: typeof next === 'string' ? next : `${next.pathname}${next.search}` },
    cookies,
  )
}

/** When this browser's session signed in: sessions are never extended, so its start. */
async function signedInAt(account: Account): Promise<Instant | null> {
  const [record] = await database().query('SELECT created_at FROM auth_session WHERE id = $1', [
    account.sessionId,
  ])
  const at = isoOf(record?.created_at)
  return at === null ? null : Instant.parse(at)
}

function nowInstant(): Instant {
  return Instant.parse(new Date().toISOString())
}

/**
 * What the erasure page shows before asking (C27.14): whether this session
 * may ask now, the date it would run from, the groups they must hand over
 * first, and what stays in each group.
 */
async function erasureState(account: Account): Promise<Response> {
  const personId = account.personId ?? noPerson()
  const at = await signedInAt(account)
  const now = nowInstant()
  const facts = await erasureFactsOf(personId)
  return json(200, {
    offered: erasuresOffered(),
    fresh: at !== null && mayAskErasure(at, now),
    dueAt: facts.waiting?.dueAt ?? erasureDueAt(now),
    waiting: facts.waiting !== null,
    alone: facts.alone,
    stays: facts.stays,
  })
}

/**
 * Asking to be erased (decision 65): only while the app offers it
 * (`erasuresOffered`), with a sign-in in the last ten minutes, and no group
 * left with nobody in charge. Every session of the account ends, and every
 * assistant it allowed; then the request is a command, logged. An answer
 * lost on the way is harmless: asking again needs a sign-in, and signing in
 * cancels whatever waited.
 */
async function askErasure(account: Account, request: Request): Promise<Response> {
  const personId = account.personId ?? noPerson()
  if (!erasuresOffered()) throw new NotConfigured('ERASURES')
  const at = await signedInAt(account)
  if (at === null || !mayAskErasure(at, nowInstant())) throw new Refused('stale')
  const facts = await erasureFactsOf(personId)
  if (facts.alone.length > 0) throw new Refused('soleOrganizer')
  const erasureId = facts.waiting?.id ?? randomUUID()
  /*
   * Sessions end first: cut here, the person is only signed out and asks
   * again. The other order could leave a request waiting with a session
   * still open, which day 8 would have to catch.
   */
  const ended = await endEverySession(account.userId)
  const commandId = randomUUID()
  const asked = await execute(
    'requestErasure',
    { commandId, input: { erasureId, groupIds: facts.groupIds } },
    personId,
    null,
    commandId,
    { kind: 'web' },
  )
  if (asked.status !== 200 && asked.status !== 204) {
    return json(asked.status, 'body' in asked ? asked.body : {}, [
      viewerCookieGone,
      ...sessionCookiesGone(request),
    ])
  }
  const waiting = (await erasureFactsOf(personId)).waiting
  await keep('erasureAsked', personId, { sessionsEnded: ended.length })
  return json(200, { dueAt: waiting?.dueAt ?? erasureDueAt(nowInstant()) }, [
    viewerCookieGone,
    ...sessionCookiesGone(request),
    returnCookieGone,
  ])
}

function noPerson(): never {
  throw new Refused('forbidden')
}

async function answer(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const [action = '', id] = url.pathname.replace(/^\/api\/account\//, '').split('/')
  const { method } = request
  const signedIn = authConfig() === null ? null : await accountOf(request)
  note({ actor: signedIn?.actor ?? null, caller: signedIn === null ? 'anonymous' : 'member' })

  if (action === 'state' && method === 'GET') {
    /* What `/entrar` draws, and where this browser stands: one read for the page. */
    return json(200, {
      ways: signInWays(),
      /* Whether saying a name makes a player here, or only a claim link does. */
      signUp: signUpWay(),
      account:
        signedIn === null
          ? null
          : {
              /* The account's own id: what an error report from this browser names it by (`lib/telemetry/sentry.ts`). */
              id: signedIn.userId,
              playerId: signedIn.actor,
              name: signedIn.name.slice(0, 80),
              /* Which account this browser is in, so a planted sign-in is seen and left. */
              email: signedIn.email,
              /*
               * Whether it may make a group here (`mayFoundGroup`): a group, or a
               * championship of no group (C27.2). The pages offer neither to
               * someone who would be refused; the commands still decide.
               */
              mayFoundGroup: signedIn.actor !== null && mayFoundGroup(signedIn.actor),
            },
    })
  }

  if (action === 'agent-request' && method === 'GET') {
    return await agentRequest(request, url)
  }

  if (method !== 'GET' && !sameOrigin(request)) throw new Refused('forbidden')

  if (action === 'verify' && method === 'POST') {
    /* A guessed link costs a try: counted by address, before the secret is looked up. */
    const wait = await overLimit(request, null, 'claims')
    if (wait !== null) return await limitedAnswer(request, wait)
    const input = ClaimSecret.safeParse(await bodyOf(request))
    return await verifyLink(input.success ? input.data.token : '', request)
  }

  if (signedIn === null) throw new Refused('signedOut')

  if (action === 'profile' && method === 'POST') {
    return await createProfile(signedIn, await bodyOf(request), request)
  }

  if (action === 'claim-links' && method === 'POST') {
    if (signedIn.actor === null) throw new Refused('forbidden')
    const input = ClaimLink.safeParse(await bodyOf(request))
    if (!input.success) throw new Refused('invalid')
    return await claimLinkFor(signedIn.actor, input.data.playerId)
  }

  if (action === 'claim' && (method === 'POST' || method === 'PUT')) {
    const wait = await overLimit(request, signedIn.actor ?? `user:${signedIn.userId}`, 'claims')
    if (wait !== null) return await limitedAnswer(request, wait)
    /* The secret comes in the body, never in an address: `POST` looks, `PUT` takes. */
    const input = ClaimSecret.safeParse(await bodyOf(request))
    if (!input.success) throw new Refused('badLink')
    return method === 'POST'
      ? await claimPreview(signedIn, input.data.token)
      : await useClaim(signedIn, input.data.token, request)
  }

  if (action === 'erasure' && method === 'GET') {
    return await erasureState(signedIn)
  }
  if (action === 'erasure' && method === 'POST') {
    return await askErasure(signedIn, request)
  }
  if (action === 'data' && id === undefined && method === 'GET') {
    const wait = await overLimit(request, signedIn.actor ?? `user:${signedIn.userId}`, 'exports')
    if (wait !== null) return await limitedAnswer(request, wait)
    return await ownData(signedIn)
  }
  if (action === 'sessions' && id === undefined && method === 'GET') {
    return await listSessions(signedIn)
  }

  if (action === 'sessions' && id !== undefined && method === 'DELETE') {
    /* `others`: every session but this one. Else one, by id, and only the account's own. */
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw new Refused('invalid')
    const ended = await database().transaction(async (tx) => {
      const [where, params] =
        id === 'others'
          ? ['user_id = $1 AND id <> $2', [signedIn.userId, signedIn.sessionId]]
          : ['user_id = $1 AND id = $2', [signedIn.userId, id]]
      const ids = await tx.query(`SELECT id FROM auth_session WHERE ${where}`, params)
      await endAgentTokens(
        tx,
        ids.map((record) => text(record, 'id')),
      )
      return await tx.query(`DELETE FROM auth_session WHERE ${where} RETURNING id`, params)
    })
    await keep('sessionsEnded', signedIn.actor, { count: ended.length })
    return json(200, { ended: ended.length })
  }

  if (action === 'agents' && id === undefined && method === 'GET') {
    return await listAgents(signedIn)
  }

  if (action === 'agents' && id !== undefined && method === 'DELETE') {
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw new Refused('invalid')
    return await revokeAgent(signedIn, id)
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
        note({
          outcome:
            error.code === 'signedOut'
              ? 'unauthenticated'
              : error.code === 'unavailable'
                ? 'unavailable'
                : 'forbidden',
        })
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
      headers.set('location', '/entrar?erro=sessao')
      return new Response(null, { status: 302, headers })
    }
    note({ caller: 'member', actor: account.actor })
    const asked = returnPath(cookieValue(request.headers.get('cookie') ?? '', returnCookie))
    if (account.actor === null) {
      /* Kept: the page after the name, or the claim, still needs to know where they were going. */
      headers.set('location', asked?.startsWith(claimPath) === true ? asked : '/entrar/perfil')
      return new Response(null, { status: 302, headers })
    }
    /* The page knows people by their Person's id, which a claimed player's was. */
    headers.append('set-cookie', viewerCookieText(account.actor, isSecure(request)))
    /* Used once: the next sign-in goes to the app. */
    headers.append('set-cookie', returnCookieGone)
    /* Signing in just cancelled their request to be erased: they are told so first (C27.14). */
    const cancelled = await cancelledJustNow(account.actor)
    headers.set('location', cancelled ? `${erasurePath}?cancelado=1` : (asked ?? '/app'))
    return new Response(null, { status: 302, headers })
  })
}

/**
 * Signing out (`/sair`): the session ends on the server, so its cookie is
 * worth nothing anywhere, and both cookies leave this browser.
 */
export function handleSignOut(request: Request): Promise<Response> {
  return observe(request, async () => {
    /* `?para=entrar`: switching accounts goes straight back to signing in. */
    const after = new URL(request.url).searchParams.get('para') === 'entrar' ? signInPath : '/'
    const headers = new Headers({ ...noStore, location: after })
    if (request.headers.get('sec-fetch-site') === 'cross-site') {
      /* Another site may not sign people out by linking here. */
      note({ outcome: 'forbidden' })
      headers.set('location', '/entrar')
      return new Response(null, { status: 302, headers })
    }
    headers.append('set-cookie', viewerCookieGone)
    /*
     * The files this person read stay in the browser's cache, kept a year under
     * their address: on a shared device the next person would open them with no
     * question to the server (C26.2). What the app keeps itself is its own to forget.
     */
    headers.set('clear-site-data', '"cache"')
    const instance = auth()
    if (instance !== null) {
      try {
        const account = await accountOf(request)
        note({
          caller: account === null ? 'anonymous' : 'member',
          actor: account?.actor ?? null,
        })
        const ended = await instance.api.signOut({ headers: request.headers, returnHeaders: true })
        for (const cookie of ended.headers.getSetCookie()) headers.append('set-cookie', cookie)
      } catch (error) {
        /*
         * The session may still stand on the server: its cookie leaves this
         * browser anyway, so it is out here, and the failure is kept.
         */
        for (const cookie of sessionCookiesGone(request)) headers.append('set-cookie', cookie)
        note({ error })
        await keep('signOutFailed', null)
      }
    }
    return new Response(null, { status: 302, headers })
  })
}

/**
 * What ending a session does to an assistant's tokens, as Better Auth's
 * provider does when it ends one itself (sign-out): the access tokens given
 * while it stood end with it, and the refresh tokens too unless the person
 * allowed `offline_access`. A session deleted here directly skips that
 * cleanup, and the delete clears `session_id`, so this runs first.
 */
/**
 * Every session of an account, and every assistant it allowed, ended in one
 * transaction: before an erasure is asked for or carried out. Answers the
 * sessions ended.
 */
export async function endEverySession(userId: string): Promise<readonly unknown[]> {
  return await database().transaction(async (tx) => {
    const sessions = await tx.query('SELECT id FROM auth_session WHERE user_id = $1', [userId])
    await endAgentTokens(
      tx,
      sessions.map((record) => text(record, 'id')),
    )
    await endAgentGrants(tx, userId)
    return await tx.query('DELETE FROM auth_session WHERE user_id = $1 RETURNING id', [userId])
  })
}

async function endAgentTokens(db: Queryable, sessionIds: readonly string[]): Promise<void> {
  if (sessionIds.length === 0) return
  const ids = JSON.stringify(sessionIds)
  const within = 'session_id IN (SELECT jsonb_array_elements_text(($1::text)::jsonb))'
  await db.query(`DELETE FROM auth_oauth_access_token WHERE ${within}`, [ids])
  await db.query(
    `DELETE FROM auth_oauth_refresh_token WHERE ${within} AND NOT (scopes ? 'offline_access')`,
    [ids],
  )
}

/** Every grant an account gave to assistants, and their tokens: when its player leaves it. */
async function endAgentGrants(db: Queryable, userId: string): Promise<void> {
  await db.query('DELETE FROM auth_oauth_access_token WHERE user_id = $1', [userId])
  await db.query('DELETE FROM auth_oauth_refresh_token WHERE user_id = $1', [userId])
  await db.query('DELETE FROM auth_oauth_consent WHERE user_id = $1', [userId])
}

/** Holds an agent's authorization request while the person signs in: `/conectar` only, a quarter of an hour. */
const agentReturnCookie = 'agent-return'
const agentReturnSeconds = 900

/** What the provider adds to a request it sends to the sign-in page: dropped before it is asked again. */
const signedOnly = new Set(['sig', 'exp', 'ba_iat', 'ba_pl', 'ba_names'])

/**
 * The provider's sign-in page for an agent's request (`/conectar/entrar`,
 * `oauth.ts`): a person who is signed in goes back to authorize, which then
 * asks for their consent; anyone else signs in first, and comes back here
 * (`return-to`), which sends them on. The request itself waits in a cookie
 * of its own: it is longer than `return-to` takes, and the provider checks
 * every part of it again when it is asked again.
 *
 * `prompt=login` and `max_age` are dropped when it is asked again: the
 * person has just signed in, or is signed in and sees which account on the
 * consent page, with a way to switch.
 */
export function handleAgentSignIn(request: Request): Promise<Response> {
  return observe(request, async () => {
    const headers = new Headers({ ...noStore })
    const url = new URL(request.url)
    const secure = isSecure(request)
    const kept = cookieValue(request.headers.get('cookie') ?? '', agentReturnCookie)
    const query = new URLSearchParams(url.search === '' ? (kept ?? '') : url.search)
    for (const name of [...query.keys()]) {
      if (signedOnly.has(name) || name.startsWith('ba_')) query.delete(name)
    }
    query.delete('max_age')
    const prompts = (query.get('prompt') ?? '').split(' ').filter((p) => p !== '' && p !== 'login')
    if (prompts.length === 0) query.delete('prompt')
    else query.set('prompt', prompts.join(' '))
    if (!query.has('client_id') || !query.has('redirect_uri')) {
      note({ caller: 'anonymous', outcome: 'invalid' })
      headers.set('location', '/entrar')
      return new Response(null, { status: 302, headers })
    }
    const account = authConfig() === null ? null : await accountOf(request)
    note({ caller: account === null ? 'anonymous' : 'member', actor: account?.actor ?? null })
    function cookie(value: string, seconds: number): string {
      return `${agentReturnCookie}=${value}; Path=/conectar; Max-Age=${String(seconds)}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`
    }
    if ((account?.actor ?? null) === null) {
      headers.append('set-cookie', cookie(encodeURIComponent(query.toString()), agentReturnSeconds))
      headers.append('set-cookie', returnCookieText('/conectar/entrar', secure))
      headers.set('location', account === null ? signInPath : '/entrar/perfil')
      return new Response(null, { status: 302, headers })
    }
    headers.append('set-cookie', cookie('', 0))
    headers.set('location', `/api/auth/oauth2/authorize?${query.toString()}`)
    return new Response(null, { status: 302, headers })
  })
}
