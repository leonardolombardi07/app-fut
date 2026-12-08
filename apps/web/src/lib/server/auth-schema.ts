import {
  bigint,
  boolean,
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

/** An account: one person, by their verified email address. */
export const authUser = pgTable(
  'auth_user',
  {
    id: text().primaryKey(),
    /* What the provider called them, if it said: only ever offered back to them as a first name. */
    name: text().notNull(),
    email: text().notNull().unique('auth_user_email_key'),
    emailVerified: boolean('email_verified').notNull(),
    image: text(),
    createdAt: time('created_at').notNull(),
    updatedAt: time('updated_at').notNull(),
    /* The player this account acts as. Absent until the person names or claims one. */
    playerId: text('player_id'),
  },
  /* One account per player: a second claim of the same player is refused by the database too. */
  (table) => [uniqueIndex('auth_user_player').on(table.playerId)],
)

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
