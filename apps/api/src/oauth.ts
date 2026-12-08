import { cimd } from '@better-auth/cimd'
import { fetchClientMetadataResource } from '@better-auth/cimd/node'
import {
  getOAuthProviderApi,
  oauthProvider,
  type OAuthOptions,
  type Scope,
} from '@better-auth/oauth-provider'
import { createAuthEndpoint } from 'better-auth/api'
import { z } from 'zod'
import { addressKey, overCount } from './limit'
import { database } from './sql'

/*
 * OAuth for agents (docs/backend.md, "Agents"): this API is an OAuth 2.1
 * authorization server for its own MCP endpoint, so a connector (Claude,
 * ChatGPT, any MCP client) can send a person through sign-in and consent and
 * then act as them with a scoped grant they can take back.
 *
 * Better Auth's provider does the protocol and the token crypto
 * (`@better-auth/oauth-provider`, and `@better-auth/cimd` for clients known
 * by a metadata document's address); this module only configures it and
 * adds what the app decides:
 *
 * - **Which tokens are good here**: only one issued for this API's MCP
 *   endpoint (RFC 8707: the `resource` the client named), at one of the two
 *   addresses it answers on. A token issued without a resource names no
 *   audience and is refused.
 * - **Tokens are opaque**, looked up by hash on every call: a revoked grant
 *   stops at once. No JWT, so no signing key to keep.
 * - **Scopes**, from the commands' own flags (`command-docs.ts`):
 *   `read` (named queries, finding and previewing commands), `write`
 *   (commands that need no confirmation), `sensitive` (commands flagged
 *   money, trust or destructive, each still behind its dry-run
 *   confirmation). `offline_access` asks for a refresh token.
 * - **Ways to register**: a Client ID Metadata Document (what the MCP
 *   specification of 2026-07-28 prefers, and what Claude and ChatGPT use
 *   first) and dynamic registration (RFC 7591, deprecated by that revision
 *   but still how older clients connect). PKCE is required of both. A
 *   metadata document's client is public (no secret); a registered one is
 *   public when it asks for `token_endpoint_auth_method: none`, else the
 *   provider issues it a secret (`client_secret_basic`). New clients are
 *   counted per address (`guardOauth`, `metadataClientAllowed`), and one
 *   nobody consented to is swept after a day (`oauth-http.ts`).
 */

/** What a person may grant an agent, as the consent page and the metadata name them. */
export const agentScopes = ['read', 'write', 'sensitive'] as const
export type AgentScope = (typeof agentScopes)[number]

/** Every scope the server knows: the agent scopes and a refresh token's. */
const knownScopes = [...agentScopes, 'offline_access'] as const

/** The scopes a connector is asked for first; `sensitive` comes by step-up, when a call needs it. */
export const firstScopes: readonly AgentScope[] = ['read', 'write']

/** How long an access token lasts. A refresh token, 30 days from its last use. */
const accessSeconds = 3600
const refreshSeconds = 60 * 60 * 24 * 30

/** The MCP endpoint's path, under each address the API answers on. */
export const mcpPath = '/api/mcp'

/** Where the person signs in, then says yes or no: pages of the web app (`/conectar`). */
export const consentPath = '/conectar'
export const consentSignInPath = '/conectar/entrar'

/** What the API is, for the metadata a connector reads. Fixed, in English, as protocol fields are. */
const resourceName = 'Football groups and championships (MCP)'

export type AgentConfig = {
  /** The web app's origin, where people are: sign-in, consent, and the issuer. */
  url: string
  /**
   * The resource identifiers tokens may be for: the MCP endpoint through the
   * web app, and at the API's own address when it has a public one
   * (`API_PUBLIC_URL`). From configuration only, never from a request.
   */
  resources: readonly string[]
}

/** A resource identifier as RFC 8707 and the MCP specification want it: no trailing slash, lowercase host. */
export function resourceOf(origin: string): string {
  return `${new URL(origin).origin}${mcpPath}`
}

/** The provider's options. One object: the token check below reads the same one. */
export function providerOptions(config: AgentConfig): OAuthOptions<Scope[]> {
  return {
    scopes: [...knownScopes],
    clientRegistrationDefaultScopes: [...knownScopes],
    /* Infers a native client from a loopback redirect (Claude Code, Cursor) without loosening web clients. */
    clientRegistrationDefaultApplicationType: 'infer',
    allowDynamicClientRegistration: true,
    allowUnauthenticatedClientRegistration: true,
    grantTypes: ['authorization_code', 'refresh_token'],
    loginPage: `${config.url}${consentSignInPath}`,
    consentPage: `${config.url}${consentPath}`,
    /* Opaque tokens, looked up by hash: no signing key, and revocation is immediate. */
    disableJwtPlugin: true,
    storeTokens: 'hashed',
    /* Marks a leaked token for secret scanners; the stored hash leaves the prefix out. */
    prefix: { opaqueAccessToken: 'ag_at_', refreshToken: 'ag_rt_' },
    accessTokenExpiresIn: accessSeconds,
    refreshTokenExpiresIn: refreshSeconds,
    /* A rotated refresh token used again is a replay: the whole family is revoked. */
    refreshTokenReuseInterval: 0,
    resources: config.resources.map((identifier) => ({
      identifier,
      name: resourceName,
      allowedScopes: [...knownScopes],
    })),
    /* The rows above keep up with `API_PUBLIC_URL` and `AUTH_URL` when they change. */
    resourceSeedMode: 'overwrite',
    /*
     * Every client may ask for every resource: both are this one API at two
     * addresses. Linking clients one by one would strand every client
     * registered before `API_PUBLIC_URL` is set.
     */
    enforcePerClientResources: false,
    /*
     * Its own limits, in the database like the rest of Better Auth's. Sized
     * for connectors' backends, which call from few addresses for all their
     * people: `guardOauth` adds the app's own counts.
     */
    rateLimit: {
      register: { window: 60, max: 60 },
      authorize: { window: 60, max: 120 },
      token: { window: 60, max: 600 },
      revoke: { window: 60, max: 120 },
      introspect: false,
      userinfo: false,
      rotateClientKeys: false,
    },
  }
}

/** Clients from metadata documents: new documents tried per address, clients made per host. */
const metadataTriesPerAddressHour = 20
const metadataClientsPerHostDay = 50

/**
 * Whether to fetch a metadata document. A client made from one is created
 * by an anonymous `GET` of authorize, so new ones are bounded. Per address,
 * the unknown documents it brings (a request with no address is not counted
 * rather than sharing one budget). Per host, the clients made from its
 * documents in the last day: rows only a valid document on that host can
 * create, so nobody else can use up a real connector's budget. Fetching
 * again for a client already known is never counted. Unused ones are swept
 * with the rest (`oauth-http.ts`).
 */
async function metadataClientAllowed(
  clientIdUrl: string,
  context: { request?: Request | undefined },
): Promise<boolean> {
  const [known] = await database().query('SELECT 1 FROM auth_oauth_client WHERE client_id = $1', [
    clientIdUrl,
  ])
  if (known !== undefined) return true
  if (
    context.request !== undefined &&
    (await overCount(
      'metadata-client',
      addressKey(context.request),
      metadataTriesPerAddressHour,
      'hour',
    )) !== null
  ) {
    return false
  }
  const [made] = await database().query(
    `SELECT count(*)::integer AS made FROM auth_oauth_client
     WHERE starts_with(client_id, $1) AND created_at > now() - interval '1 day'`,
    [`${new URL(clientIdUrl).origin}/`],
  )
  return Number(made?.made ?? 0) < metadataClientsPerHostDay
}

/** The provider and its companions, for `auth.ts`. */
export function agentPlugins(options: OAuthOptions<Scope[]>) {
  return [
    oauthProvider(options),
    cimd({
      /* Resolves once, refuses private addresses, pins the connection, follows no redirect. */
      fetchClientMetadataResource,
      metadataProfile: 'mcp-2026-07-28',
      isMetadataDocumentUrlAllowed: metadataClientAllowed,
    }),
    agentTokens(options),
  ] as const
}

/** The endpoints Better Auth's provider has that nothing here uses: shut (`auth.ts`). */
export const unusedOauthPaths = [
  '/.well-known/openid-configuration',
  '/oauth2/continue',
  '/oauth2/userinfo',
  '/oauth2/introspect',
  '/oauth2/end-session',
  '/oauth2/end-session/confirm',
  '/oauth2/public-client',
  '/oauth2/public-client-prelogin',
  '/oauth2/create-client',
  '/oauth2/get-client',
  '/oauth2/get-clients',
  '/oauth2/update-client',
  '/oauth2/delete-client',
  '/oauth2/client/rotate-secret',
  '/oauth2/client/rotate-keys',
  '/oauth2/get-consent',
  '/oauth2/get-consents',
  '/oauth2/update-consent',
  '/oauth2/delete-consent',
  '/admin/oauth2/create-client',
  '/admin/oauth2/update-client',
  '/admin/oauth2/resources',
  '/admin/oauth2/resources/:identifier',
  '/admin/oauth2/resources/:identifier/clients/:client_id',
] as const

/** What a valid access token says, as the provider checked it. */
export type CheckedToken =
  | {
      active: true
      userId: string
      clientId: string
      scopes: readonly string[]
      audience: readonly string[]
    }
  | { active: false }

const Checked = z.object({
  sub: z.string(),
  client_id: z.string(),
  scope: z.string().optional(),
  aud: z.union([z.string(), z.array(z.string())]).optional(),
})

/**
 * A server-only endpoint (never on the HTTP router) that asks the provider
 * whether an access token is active: its hash is found, it has not expired
 * or been revoked, its client is not disabled, and its session, when it is
 * bound to one, still stands. The audience is the caller's to check.
 */
function agentTokens(options: OAuthOptions<Scope[]>) {
  return {
    id: 'agent-tokens',
    endpoints: {
      checkAgentToken: createAuthEndpoint.serverOnly(
        { method: 'POST', body: z.object({ token: z.string().min(1).max(500) }) },
        async (ctx): Promise<CheckedToken> => {
          let payload: unknown
          try {
            payload = await getOAuthProviderApi(ctx, options).requireActiveAccessToken(
              ctx.body.token,
            )
          } catch {
            return { active: false }
          }
          const parsed = Checked.safeParse(payload)
          if (!parsed.success) return { active: false }
          const { sub, client_id: clientId, scope, aud } = parsed.data
          return {
            active: true,
            userId: sub,
            clientId,
            scopes: (scope ?? '').split(' ').filter(Boolean),
            audience: aud === undefined ? [] : typeof aud === 'string' ? [aud] : aud,
          }
        },
      ),
    },
  }
}
