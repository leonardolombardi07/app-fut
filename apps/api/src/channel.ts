import { Instant, isMinorOn } from '@repo/domain'
import { auth, authConfig } from './auth'
import { agentScopes, type AgentScope } from './oauth'
import { resourceFor } from './oauth-http'
import { note } from './context'
import { actorOf, feedActorOf } from './session'
import { database, textOrNull } from './sql'
import { read } from './store'

/*
 * Through what a person acts: the web app, the operator's scripts, or an
 * agent (a model driving the API for them), and for an agent which client.
 * The actor says who; the channel says how, and is kept with every applied
 * command (`store_commands.channel`, `client`) and on every request line.
 *
 * An agent never has rights of its own: it acts as the person it was given
 * a credential for, with exactly that person's permissions.
 */

export type Channel =
  /** The app's own pages, with the session cookie. */
  | { kind: 'web' }
  /** `ADMIN_TOKEN`: the operator's scripts, row upgrades, a replay. */
  | { kind: 'operator' }
  /**
   * A model, through `/api/mcp`. `client` is what it calls itself, or the
   * OAuth client its token was issued to. `scopes` is what that grant allows;
   * absent for the session cookie on `/api/mcp`, which is the person at their
   * own browser, bound by confirmations only.
   */
  | { kind: 'agent'; client: string; scopes?: readonly AgentScope[] }

/** What a client says it is, made safe for a log line and a column: short, plain characters only. */
export function clientLabel(name: string | undefined, version?: string): string {
  function clean(value: string): string {
    return value
      .replace(/[^\w .:+-]/g, '')
      .trim()
      .slice(0, 60)
  }
  const label = clean(name ?? '')
  if (label === '') return 'unknown'
  const release = clean(version ?? '')
  return release === '' ? label : `${label}/${release}`
}

/** Who a credential that is not the session cookie stands for, the client it was issued to, and what it may do. */
export type AgentGrant = {
  actor: string
  /** The client as it names itself, with what tells two apart: the host of a metadata document, or the start of its id. */
  client: string
  /** The OAuth client's id, for a log line and for taking the grant back. */
  clientId: string
  scopes: readonly AgentScope[]
  /** Whether the grant carries a refresh token (`offline_access`): a step-up asks for it again. */
  offline: boolean
}

/** Why a bearer token signs nobody in: said in the challenge and on the request line. */
export type GrantRefusal =
  /** Unknown, expired, revoked, or its client disabled: sign in again. */
  | 'invalid'
  /** Issued for another resource, or for none (RFC 8707): not good here. */
  | 'audience'
  /** The account has no player yet: it must finish signing up in the app. */
  | 'noPlayer'
  /** A minor's account: no agent acts for one (the owner's decision to confirm). */
  | 'minor'

/** The client's name, made safe, and what tells two clients of one name apart. */
function grantClient(name: string | null, clientId: string): string {
  const tag = URL.canParse(clientId) ? new URL(clientId).host : clientId.slice(0, 8)
  return clientLabel(name ?? 'client', tag)
}

/**
 * The seam for an agent's own credential: `Authorization: Bearer ...`, an
 * OAuth access token this API issued (`oauth.ts`). The provider checks the
 * token (its hash is known, it has not expired or been revoked, its client
 * is not disabled); here, that it was issued for this API's MCP endpoint
 * at the address it is used on (its audience: `resource`, the MCP endpoint
 * through the web app or at the API's own address), and who it stands for:
 * the account's player, never a minor's. The scopes are what the person
 * allowed on the consent page.
 */
export async function agentGrantOf(
  token: string,
  resource: string,
): Promise<{ ok: true; grant: AgentGrant } | { ok: false; reason: GrantRefusal }> {
  const config = authConfig()
  const instance = auth()
  if (config === null || instance === null) return { ok: false, reason: 'invalid' }
  const checked = await instance.api.checkAgentToken({ body: { token } })
  if (!checked.active) return { ok: false, reason: 'invalid' }
  /* Whose grant it is, even when it is refused below: the same id a signed-in page's report carries. */
  note({ account: checked.userId })
  if (!config.agentResources.includes(resource) || !checked.audience.includes(resource)) {
    return { ok: false, reason: 'audience' }
  }
  const [found] = await database().query(
    /* Who the grant acts as: the account's Person once it has one (P2), else its player. */
    `SELECT COALESCE(u.person_id, u.player_id) AS actor, c.name FROM auth_user u, auth_oauth_client c
     WHERE u.id = $1 AND c.client_id = $2`,
    [checked.userId, checked.clientId],
  )
  const playerId = found === undefined ? null : textOrNull(found, 'actor')
  if (found === undefined || playerId === null) return { ok: false, reason: 'noPlayer' }
  const { result: minor } = await read((_backend, db) => {
    const player = db.get('people', playerId) ?? db.get('players', playerId)
    return player === undefined
      ? undefined
      : isMinorOn(player, Instant.parse(new Date().toISOString()))
  })
  if (minor === undefined) return { ok: false, reason: 'noPlayer' }
  if (minor) return { ok: false, reason: 'minor' }
  return {
    ok: true,
    grant: {
      actor: playerId,
      client: grantClient(textOrNull(found, 'name'), checked.clientId),
      clientId: checked.clientId,
      scopes: agentScopes.filter((scope) => checked.scopes.includes(scope)),
      offline: checked.scopes.includes('offline_access'),
    },
  }
}

function bearerOf(request: Request): string | undefined {
  const [, token] = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') ?? '') ?? []
  return token
}

/** Who a request acts as, and through what. */
export type Caller = { actor: string | null; channel: Channel }

/**
 * The caller of a request to `/api/v1`: the session cookie, which is the web
 * app. A bearer token signs nobody in here and the cookie beside it is not
 * read: an agent's token is issued for the MCP endpoint alone (its
 * audience), and the resource lists here still answer every row to any
 * signed-in caller (docs/backend.md, "Agents").
 */
export async function callerOf(request: Request): Promise<Caller> {
  if (bearerOf(request) !== undefined) {
    return { actor: null, channel: { kind: 'agent', client: 'unknown' } }
  }
  return { actor: await actorOf(request), channel: { kind: 'web' } }
}

/** `callerOf` for the change feed's poll: its session lookup is remembered a while (`feedActorOf`). */
export async function feedCallerOf(request: Request): Promise<Caller> {
  if (bearerOf(request) !== undefined) {
    return { actor: null, channel: { kind: 'agent', client: 'unknown' } }
  }
  return { actor: await feedActorOf(request), channel: { kind: 'web' } }
}

/** The caller of a request to the MCP endpoint. */
export type AgentCaller =
  /** An access token this API issued for it, and still good. */
  | { kind: 'grant'; grant: AgentGrant }
  /** A bearer token that signs nobody in, and why. */
  | { kind: 'refused'; reason: GrantRefusal }
  /** No bearer: the session cookie's person, if any (a page of this app, or nobody). */
  | { kind: 'cookie'; actor: string | null }

/**
 * The caller of a request to the MCP endpoint: an agent's token when one is
 * sent (and then never the cookie beside it), else the session cookie.
 */
export async function agentCallerOf(request: Request): Promise<AgentCaller> {
  const token = bearerOf(request)
  if (token !== undefined) {
    const answer = await agentGrantOf(token, resourceFor(request))
    return answer.ok
      ? { kind: 'grant', grant: answer.grant }
      : { kind: 'refused', reason: answer.reason }
  }
  return { kind: 'cookie', actor: await actorOf(request) }
}
