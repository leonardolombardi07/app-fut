import { sql } from 'drizzle-orm'
import {
  bigint,
  boolean,
  customType,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'

/*
 * The tables of sign-in (docs/backend.md, package 6). The first five are
 * Better Auth's, declared here by hand from what the installed version asks
 * for (`getAuthTables` on the options of `auth.ts`): its own CLI never runs,
 * and a migration made by Drizzle Kit from this file is the only thing that
 * creates them. The keys are Better Auth's field names; only the column names
 * are ours. The last two are the app's own.
 *
 * An email address lives here and nowhere else: never in a contract row,
 * never in a log line.
 *
 * Every time is `timestamptz`: the adapter reaches the database through the
 * `Database` seam (`auth-database.ts`), whose two drivers both hand such a
 * column back as a `Date`.
 */

function time(name: string) {
  return timestamp(name, { withTimezone: true })
}

/**
 * An account: one person, by their verified email address. These are the
 * columns the running build reads and writes (`auth.ts` makes its table of
 * them alone): never `player_id`, so nothing it sends names a column P3d
 * drops (docs/design/person-player.md, section 6.3).
 */
export const authUserColumns = {
  id: text().primaryKey(),
  /* What the provider called them, if it said: only ever offered back to them as a first name. */
  name: text().notNull(),
  email: text().notNull().unique('auth_user_email_key'),
  emailVerified: boolean('email_verified').notNull(),
  image: text(),
  createdAt: time('created_at').notNull(),
  updatedAt: time('updated_at').notNull(),
  /*
   * The Person this account is (docs/design/person-player.md): the actor.
   * Written from P2 on; one account per Person, by a unique index made apart
   * (migration `20261211025605_person_player_indexes`), like
   * `store_commands_command_id`.
   */
  personId: text('person_id'),
}

/**
 * The table as the database holds it, for Drizzle Kit: with `player_id`, the
 * old shape's actor, which no build reads since P3b nor writes since P3c, until
 * P3d drops it. Its unique index went with P3c (`20261212084546_auth_user_player_index`):
 * an account that moved on keeps a stale value there, which must not refuse
 * the release before when it writes the column.
 */
export const authUser = pgTable('auth_user', {
  ...authUserColumns,
  playerId: text('player_id'),
})

export const authSession = pgTable(
  'auth_session',
  {
    id: text().primaryKey(),
    expiresAt: time('expires_at').notNull(),
    token: text().notNull().unique('auth_session_token_key'),
    createdAt: time('created_at').notNull(),
    updatedAt: time('updated_at').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
  },
  (table) => [index('auth_session_user').on(table.userId)],
)

/** A way into an account: one row per provider the person has used. */
export const authAccount = pgTable(
  'auth_account',
  {
    id: text().primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: time('access_token_expires_at'),
    refreshTokenExpiresAt: time('refresh_token_expires_at'),
    scope: text(),
    password: text(),
    createdAt: time('created_at').notNull(),
    updatedAt: time('updated_at').notNull(),
  },
  (table) => [
    index('auth_account_user').on(table.userId),
    uniqueIndex('auth_account_provider').on(table.providerId, table.accountId),
  ],
)

/** Short-lived secrets: an emailed link (only its hash), the state of an OAuth round trip. */
export const authVerification = pgTable(
  'auth_verification',
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: time('expires_at').notNull(),
    createdAt: time('created_at').notNull(),
    updatedAt: time('updated_at').notNull(),
  },
  (table) => [index('auth_verification_identifier').on(table.identifier)],
)

/** Better Auth's rate limits, in the database: a serverless instance remembers nothing. */
export const authRateLimit = pgTable('auth_rate_limit', {
  id: text().primaryKey(),
  key: text().notNull().unique('auth_rate_limit_key_key'),
  count: integer().notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
})

/**
 * A link that hands a player to whoever opens it signed in: made by an
 * organizer for someone they added, or by the operator. Only the hash of its
 * secret is kept; it works once and for a few days (`account.ts`).
 */
export const authClaims = pgTable(
  'auth_claims',
  {
    tokenHash: text('token_hash').primaryKey(),
    playerId: text('player_id').notNull(),
    /* The organizer's player id, or `operator`. */
    madeBy: text('made_by').notNull(),
    /* `claim`: a profile nobody has. `rebind`: the operator moves a player to another account. */
    kind: text().notNull(),
    createdAt: time('created_at').notNull().defaultNow(),
    expiresAt: time('expires_at').notNull(),
    usedAt: time('used_at'),
    /* The account that used it. */
    usedBy: text('used_by'),
  },
  (table) => [index('auth_claims_player').on(table.playerId)],
)

/**
 * Every email asked for, by a keyed hash of its address: what limits how
 * often one address may be written to, whoever asks. Never the address.
 */
export const authEmailSends = pgTable(
  'auth_email_sends',
  {
    id: text().primaryKey(),
    addressHash: text('address_hash').notNull(),
    at: time('at').notNull().defaultNow(),
  },
  (table) => [
    index('auth_email_sends_address').on(table.addressHash, table.at),
    /* The totals across every address, and the clearing of old rows. */
    index('auth_email_sends_at').on(table.at),
  ],
)

/*
 * OAuth for agents (docs/backend.md, "Agents"): Better Auth's OAuth provider
 * (`@better-auth/oauth-provider`, with `@better-auth/cimd`), declared from
 * what the installed version asks for (`getAuthTables`), as above. An MCP
 * client (Claude, ChatGPT) is an OAuth client here; a person's consent to it
 * is a grant; what it holds are tokens, of which only a hash is kept.
 *
 * A list of strings or an object is `jsonb` (`json` below): the adapter
 * hands over a JavaScript value and expects one back.
 */

/**
 * `jsonb`, written as `($1::text)::jsonb`, as `transfer.ts` writes JSON. A
 * plain `jsonb` column would pass JSON text as a parameter Postgres types
 * `jsonb`, which the `postgres` driver serializes again: a JSON string in
 * the column, not the list (seen on Neon; PGlite parses it instead). Read
 * back, both drivers give the parsed value.
 */
const json = customType<{ data: unknown; driverData: unknown }>({
  dataType() {
    return 'jsonb'
  },
  toDriver(value) {
    return sql`(${JSON.stringify(value)}::text)::jsonb`
  },
})

/** A client: registered by itself (RFC 7591), or known by its metadata document's address. */
export const authOauthClient = pgTable(
  'auth_oauth_client',
  {
    id: text().primaryKey(),
    clientId: text('client_id').notNull().unique('auth_oauth_client_client_id_key'),
    /* Only a hash, and only for a confidential client; connectors are public. */
    clientSecret: text('client_secret'),
    clientDiscoveryId: text('client_discovery_id'),
    disabled: boolean(),
    skipConsent: boolean('skip_consent'),
    enableEndSession: boolean('enable_end_session'),
    subjectType: text('subject_type'),
    scopes: json(),
    clientCredentialsScopes: json('client_credentials_scopes'),
    userId: text('user_id').references(() => authUser.id, { onDelete: 'cascade' }),
    createdAt: time('created_at'),
    updatedAt: time('updated_at'),
    /* As the client names itself: shown on the consent page as its claim, never vouched for. */
    name: text(),
    uri: text(),
    icon: text(),
    contacts: json(),
    tos: text(),
    policy: text(),
    softwareId: text('software_id'),
    softwareVersion: text('software_version'),
    softwareStatement: text('software_statement'),
    redirectUris: json('redirect_uris').notNull(),
    postLogoutRedirectUris: json('post_logout_redirect_uris'),
    backchannelLogoutUri: text('backchannel_logout_uri'),
    backchannelLogoutSessionRequired: boolean('backchannel_logout_session_required'),
    tokenEndpointAuthMethod: text('token_endpoint_auth_method'),
    applicationType: text('application_type'),
    jwks: text(),
    jwksUri: text('jwks_uri'),
    grantTypes: json('grant_types'),
    responseTypes: json('response_types'),
    requirePKCE: boolean('require_pkce'),
    dpopBoundAccessTokens: boolean('dpop_bound_access_tokens'),
    referenceId: text('reference_id'),
    /* What registered it: a keyed hash of the address, for the per-address cap. Never the address. */
    metadata: json(),
  },
  (table) => [
    index('auth_oauth_client_user').on(table.userId),
    /* Unused clients expire, oldest first (`agents.ts`). */
    index('auth_oauth_client_created').on(table.createdAt),
  ],
)

/** What tokens may be for (RFC 8707): this API's MCP endpoint, at each address it answers on. */
export const authOauthResource = pgTable('auth_oauth_resource', {
  id: text().primaryKey(),
  identifier: text().notNull().unique('auth_oauth_resource_identifier_key'),
  name: text().notNull(),
  accessTokenTtl: integer('access_token_ttl'),
  refreshTokenTtl: integer('refresh_token_ttl'),
  signingAlgorithm: text('signing_algorithm'),
  signingKeyId: text('signing_key_id'),
  allowedScopes: json('allowed_scopes'),
  customClaims: json('custom_claims'),
  dpopBoundAccessTokensRequired: boolean('dpop_bound_access_tokens_required'),
  disabled: boolean(),
  createdAt: time('created_at'),
  updatedAt: time('updated_at'),
  policyVersion: integer('policy_version'),
  metadata: json(),
})

/** Which client may ask for which resource; unused while every client may ask for all. */
export const authOauthClientResource = pgTable(
  'auth_oauth_client_resource',
  {
    id: text().primaryKey(),
    clientId: text('client_id')
      .notNull()
      .references(() => authOauthClient.clientId, { onDelete: 'cascade' }),
    resourceId: text('resource_id')
      .notNull()
      .references(() => authOauthResource.identifier, { onDelete: 'cascade' }),
    metadata: json(),
    createdAt: time('created_at'),
  },
  (table) => [
    uniqueIndex('auth_oauth_client_resource_pair').on(table.clientId, table.resourceId),
    index('auth_oauth_client_resource_resource').on(table.resourceId),
  ],
)

/** A refresh token, by its hash. Rotated on every use; a replay of a rotated one ends the family. */
export const authOauthRefreshToken = pgTable(
  'auth_oauth_refresh_token',
  {
    id: text().primaryKey(),
    token: text().notNull().unique('auth_oauth_refresh_token_token_key'),
    clientId: text('client_id')
      .notNull()
      .references(() => authOauthClient.clientId, { onDelete: 'cascade' }),
    sessionId: text('session_id').references(() => authSession.id, { onDelete: 'set null' }),
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    authorizationCodeId: text('authorization_code_id'),
    resources: json(),
    requestedUserInfoClaims: json('requested_user_info_claims'),
    expiresAt: time('expires_at'),
    createdAt: time('created_at'),
    revoked: time('revoked'),
    rotatedAt: time('rotated_at'),
    /* What a replay inside the reuse interval gets again; the interval is 0, so never kept. */
    rotationReplayResponse: text('rotation_replay_response'),
    rotationReplayExpiresAt: time('rotation_replay_expires_at'),
    authTime: time('auth_time'),
    confirmation: json(),
    scopes: json().notNull(),
  },
  (table) => [
    index('auth_oauth_refresh_token_client').on(table.clientId),
    index('auth_oauth_refresh_token_session').on(table.sessionId),
    index('auth_oauth_refresh_token_user').on(table.userId),
    index('auth_oauth_refresh_token_code').on(table.authorizationCodeId),
    /* Spent tokens are swept by age (`sweep` in `oauth-http.ts`). */
    index('auth_oauth_refresh_token_expires').on(table.expiresAt),
  ],
)

/** An access token, by its hash: opaque, so a revoked one stops at once. */
export const authOauthAccessToken = pgTable(
  'auth_oauth_access_token',
  {
    id: text().primaryKey(),
    token: text().unique('auth_oauth_access_token_token_key'),
    clientId: text('client_id')
      .notNull()
      .references(() => authOauthClient.clientId, { onDelete: 'cascade' }),
    sessionId: text('session_id').references(() => authSession.id, { onDelete: 'set null' }),
    userId: text('user_id').references(() => authUser.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    authorizationCodeId: text('authorization_code_id'),
    resources: json(),
    requestedUserInfoClaims: json('requested_user_info_claims'),
    refreshId: text('refresh_id').references(() => authOauthRefreshToken.id, {
      onDelete: 'cascade',
    }),
    expiresAt: time('expires_at'),
    createdAt: time('created_at'),
    revoked: time('revoked'),
    confirmation: json(),
    scopes: json().notNull(),
  },
  (table) => [
    index('auth_oauth_access_token_client').on(table.clientId),
    index('auth_oauth_access_token_session').on(table.sessionId),
    index('auth_oauth_access_token_user').on(table.userId),
    index('auth_oauth_access_token_code').on(table.authorizationCodeId),
    index('auth_oauth_access_token_refresh').on(table.refreshId),
    /* Spent tokens are swept by age (`sweep` in `oauth-http.ts`). */
    index('auth_oauth_access_token_expires').on(table.expiresAt),
  ],
)

/** A person's grant to a client: the scopes they allowed. Taken back from `/entrar`. */
export const authOauthConsent = pgTable(
  'auth_oauth_consent',
  {
    id: text().primaryKey(),
    clientId: text('client_id')
      .notNull()
      .references(() => authOauthClient.clientId, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => authUser.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    resources: json(),
    requestedUserInfoClaims: json('requested_user_info_claims'),
    scopes: json().notNull(),
    createdAt: time('created_at'),
    updatedAt: time('updated_at'),
  },
  (table) => [
    index('auth_oauth_consent_client').on(table.clientId),
    index('auth_oauth_consent_user').on(table.userId),
  ],
)

/** A client assertion's id, spent once (`private_key_jwt`); none of today's connectors uses one. */
export const authOauthClientAssertion = pgTable('auth_oauth_client_assertion', {
  id: text().primaryKey(),
  expiresAt: time('expires_at').notNull(),
})
