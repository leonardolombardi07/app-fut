import { type Queryable } from './sql'

/*
 * The tables of the first real store. Rows are kept as the contract has them,
 * one per resource and key, as the exact JSON text that was written (a `jsonb`
 * column would reorder the keys of every object). Deliberately generic: the
 * typed schema of architecture.md section 8 replaces it, and `exportAll` in
 * `store.ts` is how the data moves there.
 */

const statements = [
  `CREATE TABLE IF NOT EXISTS store_meta (
     id integer PRIMARY KEY CHECK (id = 1),
     seq bigint NOT NULL
   )`,
  `INSERT INTO store_meta (id, seq) VALUES (1, 0) ON CONFLICT (id) DO NOTHING`,
  /* A row that was removed stays, marked `gone`, so every instance learns of it. */
  `CREATE TABLE IF NOT EXISTS store_rows (
     resource text NOT NULL,
     key text NOT NULL,
     data text,
     gone boolean NOT NULL DEFAULT false,
     seq bigint NOT NULL,
     PRIMARY KEY (resource, key)
   )`,
  `CREATE INDEX IF NOT EXISTS store_rows_seq ON store_rows (seq)`,
  /* Which resources each write changed and which client made it: what the others are told. */
  `CREATE TABLE IF NOT EXISTS store_changes (
     seq bigint PRIMARY KEY,
     origin text,
     resources text NOT NULL,
     at timestamptz NOT NULL DEFAULT now()
   )`,
  /* Every command that was applied, as it arrived: who, when, and the ids the server made for it. */
  `CREATE TABLE IF NOT EXISTS store_commands (
     seq bigint PRIMARY KEY,
     command_id text NOT NULL,
     name text NOT NULL,
     actor text,
     at timestamptz NOT NULL,
     body text NOT NULL,
     minted text NOT NULL
   )`,
  /* Added for observability: which request applied it, and how long until it was stored. */
  `ALTER TABLE store_commands ADD COLUMN IF NOT EXISTS request_id text`,
  `ALTER TABLE store_commands ADD COLUMN IF NOT EXISTS duration_ms integer`,
  `CREATE INDEX IF NOT EXISTS store_commands_at ON store_commands (at)`,
  `CREATE INDEX IF NOT EXISTS store_commands_request ON store_commands (request_id)`,
  /*
   * What went wrong, kept for 30 days: refused commands, the server's own
   * failures and what browsers report. Never a request body; `detail` is JSON text.
   */
  `CREATE TABLE IF NOT EXISTS store_events (
     id bigserial PRIMARY KEY,
     at timestamptz NOT NULL DEFAULT now(),
     kind text NOT NULL,
     request_id text,
     trace_id text,
     actor text,
     client_id text,
     route text,
     command text,
     command_id text,
     status integer,
     code text,
     message text,
     detail text
   )`,
  `CREATE INDEX IF NOT EXISTS store_events_at ON store_events (at)`,
  `CREATE INDEX IF NOT EXISTS store_events_request ON store_events (request_id)`,
  `CREATE INDEX IF NOT EXISTS store_events_client ON store_events (client_id, at)`,
  `CREATE TABLE IF NOT EXISTS store_files (
     id text PRIMARY KEY,
     content_type text NOT NULL,
     bytes bytea NOT NULL
   )`,
  /* A sign-in link's secret is kept only as its hash. */
  `CREATE TABLE IF NOT EXISTS store_sessions (
     token_hash text PRIMARY KEY,
     player_id text NOT NULL,
     created_at timestamptz NOT NULL DEFAULT now()
   )`,
]

/** Create whatever is missing. Safe to run again. */
export async function createTables(db: Queryable): Promise<void> {
  for (const statement of statements) await db.query(statement)
}
