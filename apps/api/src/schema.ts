import { sql } from 'drizzle-orm'
import {
  bigint,
  bigserial,
  boolean,
  bytea,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core'

/*
 * The tables of the first real store, declared once. Drizzle Kit reads this
 * file and writes the migrations in `apps/api/migrations` (`pnpm db:generate`);
 * nothing at run time imports it: queries stay plain SQL on the `Database`
 * seam of `sql.ts` until the typed store (docs/backend.md, "Typed store").
 *
 * Rows are kept as the contract has them, one per resource and key, as the
 * exact JSON text that was written (a `jsonb` column would reorder the keys
 * of every object). Deliberately generic: the typed schema of architecture.md
 * section 8 replaces it, and the export is how the data moves there.
 *
 * A change here ships under the rules of "Migrations and rollback" in
 * docs/backend.md: it only adds, and the release before it keeps working.
 */

/** One row: how far the store has got, which timeline it is on, and the shape of its rows. */
export const storeMeta = pgTable(
  'store_meta',
  {
    id: integer().primaryKey(),
    seq: bigint({ mode: 'number' }).notNull(),
    /* Changed by the operator after a restore: an instance that remembers another drops what it read. */
    epoch: text().notNull().default('0'),
    /* The highest row shape any release has written here (docs/backend.md, rule 2). */
    shape: integer().notNull().default(1),
    /* Set while an import loads this store, to that import's name: nothing else writes meanwhile. */
    importing: text(),
    /*
     * Which store serves (docs/backend.md, "Typed store"): `rows` (this file's
     * generic rows) or `typed` (`typed-schema.ts`), set only by the move.
     */
    engine: text().notNull().default('rows'),
    /* How far the typed tables have taken in `store_rows`: behind `seq` after the previous build wrote. */
    typedSeq: bigint('typed_seq', { mode: 'number' }).notNull().default(0),
    /* False from the first write that leaves `store_rows` behind (a later release): no going back then. */
    rowsCurrent: boolean('rows_current').notNull().default(true),
    /*
     * Raised whenever the typed tables change outside a keyed write (a sync,
     * the move, going back): every instance holding another drops what it read.
     */
    typedGeneration: integer('typed_generation').notNull().default(0),
    /*
     * The lowest version a "since" read is answered from the subject log
     * (docs/design/data-loading.md section 4): raised by pruning and by every
     * change of the typed tables outside a keyed write, so a device holding
     * less reads its subjects whole.
     */
    subjectsFloor: bigint('subjects_floor', { mode: 'number' }).notNull().default(0),
    /*
     * The last write the subject log holds. A write that finds it behind the
     * head (one that did not log, such as the previous build's) raises the
     * floor; a read treats it the same way.
     */
    subjectsSeq: bigint('subjects_seq', { mode: 'number' }).notNull().default(0),
    /*
     * The same pair for `scope_heads` (C22.8 part 2, step 4): a scope's copy
     * read at or after the floor, whose head is not past it, is unchanged.
     */
    scopesFloor: bigint('scopes_floor', { mode: 'number' }).notNull().default(0),
    scopesSeq: bigint('scopes_seq', { mode: 'number' }).notNull().default(0),
    /*
     * When a page last read by subject (`POST /subjects`), to within ten
     * minutes: going back to `store_rows` is refused within a day of it,
     * since such pages cannot read the rows engine, unless the web build
     * that reads by subject was rolled back first (`move --back`).
     */
    subjectsReadAt: timestamp('subjects_read_at', { withTimezone: true }),
  },
  (table) => [
    check('store_meta_id_check', sql`${table.id} = 1`),
    check('store_meta_engine_check', sql`${table.engine} IN ('rows', 'typed')`),
  ],
)

/** A row that was removed stays, marked `gone`, so every instance learns of it. */
export const storeRows = pgTable(
  'store_rows',
  {
    resource: text().notNull(),
    key: text().notNull(),
    data: text(),
    gone: boolean().notNull().default(false),
    seq: bigint({ mode: 'number' }).notNull(),
  },
  (table) => [
    primaryKey({ name: 'store_rows_pkey', columns: [table.resource, table.key] }),
    index('store_rows_seq').on(table.seq),
  ],
)

/** Which resources each write changed and which client made it: what the others are told. */
export const storeChanges = pgTable('store_changes', {
  seq: bigint({ mode: 'number' }).primaryKey(),
  origin: text(),
  resources: text().notNull(),
  at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  /* The rows it changed, as JSON `[resource, key]` pairs: how the typed store catches up. Empty from the rows engine. */
  keys: text(),
  /* Whose rows it changed (`g:<group>`, `p:<player>`, ...): who is told. Empty from the rows engine: everyone is. */
  scopes: text().array(),
})

/** Every command that was applied, as it arrived: who, when, and the ids the server made for it. */
export const storeCommands = pgTable(
  'store_commands',
  {
    seq: bigint({ mode: 'number' }).primaryKey(),
    commandId: text('command_id').notNull(),
    name: text().notNull(),
    actor: text(),
    at: timestamp({ withTimezone: true }).notNull(),
    body: text().notNull(),
    minted: text().notNull(),
    /* Which request applied it, and how long until it was stored. */
    requestId: text('request_id'),
    durationMs: integer('duration_ms'),
    /*
     * Through what it was applied (`channel.ts`): web, operator or agent, and
     * for an agent what its client calls itself. Empty before package 5.
     */
    channel: text(),
    client: text(),
  },
  (table) => [
    index('store_commands_at').on(table.at),
    index('store_commands_request').on(table.requestId),
  ],
)

/**
 * What went wrong, kept for 30 days: refused commands, the server's own
 * failures and what browsers report. Never a request body; `detail` is JSON text.
 */
export const storeEvents = pgTable(
  'store_events',
  {
    id: bigserial({ mode: 'number' }).primaryKey(),
    at: timestamp({ withTimezone: true }).notNull().defaultNow(),
    kind: text().notNull(),
    requestId: text('request_id'),
    traceId: text('trace_id'),
    actor: text(),
    clientId: text('client_id'),
    route: text(),
    command: text(),
    commandId: text('command_id'),
    status: integer(),
    code: text(),
    message: text(),
    detail: text(),
  },
  (table) => [
    index('store_events_at').on(table.at),
    index('store_events_request').on(table.requestId),
    index('store_events_client').on(table.clientId, table.at),
  ],
)

export const storeFiles = pgTable('store_files', {
  id: text().primaryKey(),
  contentType: text('content_type').notNull(),
  bytes: bytea().notNull(),
})

/** A sign-in link's secret is kept only as its hash. */
export const storeSessions = pgTable('store_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  playerId: text('player_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

/** Row upgrades that ran, by name: each runs once (docs/backend.md, rule 3). */
export const storeUpgrades = pgTable('store_upgrades', {
  name: text().primaryKey(),
  appliedAt: timestamp('applied_at', { withTimezone: true }).notNull().defaultNow(),
  /* Where the store moved to, when the upgrade changed rows. */
  seq: bigint({ mode: 'number' }),
})

/**
 * How many requests a caller made in a window, for the MCP endpoint's limit:
 * shared by every instance, unlike memory. `caller` is an actor id or a hash
 * of an address, never the address. Rows of past windows are pruned.
 */
export const storeLimits = pgTable(
  'store_limits',
  {
    caller: text().notNull(),
    windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
    count: integer().notNull(),
  },
  (table) => [primaryKey({ columns: [table.caller, table.windowStart] })],
)
