import { actorOf } from './session'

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
  /** A model, through `/api/mcp` or with an agent's credential. `client` is what it calls itself. */
  | { kind: 'agent'; client: string }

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

/** Who a credential that is not the session cookie stands for, and the client it was issued to. */
export type AgentGrant = { actor: string; client: string }

/** Grants by token: none until OAuth for agents issues them. */
const issued: ReadonlyMap<string, AgentGrant> = new Map()

/**
 * The seam for an agent's own credential: `Authorization: Bearer ...`.
 *
 * It answers nothing today, so a bearer token signs nobody in. OAuth for
 * agents fills it (docs/backend.md, "Agents"): check the token (issuer,
 * audience, expiry), and answer the person it was granted by and the OAuth
 * client it was granted to.
 */
export function agentGrantOf(token: string): Promise<AgentGrant | null> {
  return Promise.resolve(issued.get(token) ?? null)
}

function bearerOf(request: Request): string | undefined {
  const [, token] = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') ?? '') ?? []
  return token
}

/** Who a request acts as, and through what. */
export type Caller = { actor: string | null; channel: Channel }

/**
 * The caller of a request to the API: an agent's credential when one is sent
 * (and then never the cookie beside it), else the session cookie, which is
 * the web app.
 */
export async function callerOf(request: Request): Promise<Caller> {
  const token = bearerOf(request)
  if (token !== undefined) {
    const grant = await agentGrantOf(token)
    return grant === null
      ? { actor: null, channel: { kind: 'agent', client: 'unknown' } }
      : { actor: grant.actor, channel: { kind: 'agent', client: clientLabel(grant.client) } }
  }
  return { actor: await actorOf(request), channel: { kind: 'web' } }
}

/**
 * The caller of a request to the MCP endpoint: always an agent. The person is
 * the credential's, or until agents have one of their own the session
 * cookie's; the client is the credential's, else what the MCP client calls
 * itself.
 */
export async function agentCallerOf(
  request: Request,
  said: string,
): Promise<{ actor: string | null; channel: Extract<Channel, { kind: 'agent' }> }> {
  const token = bearerOf(request)
  if (token !== undefined) {
    const grant = await agentGrantOf(token)
    return {
      actor: grant?.actor ?? null,
      channel: { kind: 'agent', client: grant === null ? said : clientLabel(grant.client) },
    }
  }
  return { actor: await actorOf(request), channel: { kind: 'agent', client: said } }
}
