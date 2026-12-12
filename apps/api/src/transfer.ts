import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { migrationState } from './migrations'
import { database, text, textOrNull, whole, type Param, type Queryable, type Row } from './sql'
import { rowShape, writeLock } from './store'

/*
 * The way out of this store and back in: everything a person made, in pieces
 * small enough for one answer each (a serverless function answers a few
 * megabytes at most), put together by `scripts/backend.mjs export` as one
 * line of JSON per record and loaded by `backend.mjs import`.
 *
 * What is in it: every row that exists (as the exact text stored), the command
 * log, the uploaded files, the sign-in sessions (hashes only), the accounts
 * (each with the player it is, the ids of its ways in: Google's subject,
 * an OIDC provider's, and the agents it allowed, each with the OAuth client
 * it allowed; never a token), which row upgrades ran, and the store's head, shape
 * and migrations. What is not: rows that were removed, the change feed,
 * `store_events` (30 days of diagnostics, about a deployment and not about
 * anyone's data), Better Auth's sessions and pending links (everyone signs in
 * again), claim links, and any provider's tokens.
 *
 * Every piece says where the store's head was when it was read. The script
 * starts over when the head moved between two pieces, so an export is one
 * moment of the store.
 */

/**
 * Bump when a record's fields change in a way an older `import` cannot read,
 * or when it holds records an older one would skip. 2: accounts. 3: agents' grants.
 */
export const exportFormat = 3

const pageSize = 500

function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : new Date(String(value)).toISOString()
}

async function headOf(db: Queryable): Promise<{ seq: number; epoch: string; shape: number }> {
  const [head] = await db.query('SELECT seq, epoch, shape FROM store_meta WHERE id = 1')
  if (!head) throw new Error('The store was not set up')
  return { seq: whole(head, 'seq'), epoch: text(head, 'epoch'), shape: whole(head, 'shape') }
}

export type ExportPart = 'meta' | 'rows' | 'commands' | 'sessions' | 'accounts' | 'files'

export function isExportPart(value: string): value is ExportPart {
  return ['meta', 'rows', 'commands', 'sessions', 'accounts', 'files'].includes(value)
}

/** A page of accounts, each with the ids of its ways in. */
async function accountsAfter(tx: Queryable, after: string): Promise<Row[]> {
  return await tx.query(
    `SELECT u.id, u.name, u.email, u.email_verified, u.image, u.created_at, u.updated_at, u.person_id,
            COALESCE((SELECT json_agg(json_build_object(
                        'id', a.id, 'accountId', a.account_id, 'providerId', a.provider_id,
                        'createdAt', a.created_at, 'updatedAt', a.updated_at) ORDER BY a.id)
                      FROM auth_account a WHERE a.user_id = u.id), '[]'::json)::text AS providers,
            COALESCE((SELECT json_agg(json_build_object('consent', row_to_json(g), 'client', row_to_json(c))
                        ORDER BY g.id)
                      FROM auth_oauth_consent g JOIN auth_oauth_client c ON c.client_id = g.client_id
                      WHERE g.user_id = u.id), '[]'::json)::text AS grants
     FROM auth_user u WHERE u.id > $1 ORDER BY u.id LIMIT $2::integer`,
    [after, pageSize],
  )
}

/**
 * One piece of the export. `after` is the `next` of the piece before (absent
 * for the first); `next` is `null` on the last piece of a part.
 */
export async function exportPart(
  part: ExportPart,
  after: string | undefined,
): Promise<{ seq: number; next: string | null; records: unknown[] }> {
  return await database().transaction(async (tx) => {
    const head = await headOf(tx)
    if (part === 'meta') {
      const migrations = await migrationState(tx)
      const upgrades = await tx.query(
        'SELECT name, applied_at, seq FROM store_upgrades ORDER BY name',
      )
      const [counts] = await tx.query(
        `SELECT (SELECT count(*) FROM store_rows WHERE NOT gone) AS rows,
                (SELECT count(*) FROM store_commands) AS commands,
                (SELECT count(*) FROM store_sessions) AS sessions,
                (SELECT count(*) FROM auth_user) AS accounts,
                (SELECT count(*) FROM store_files) AS files`,
      )
      const applied = await tx.query('SELECT name FROM drizzle.__drizzle_migrations ORDER BY name')
      return {
        seq: head.seq,
        next: null,
        records: [
          {
            type: 'meta',
            format: exportFormat,
            at: new Date().toISOString(),
            seq: head.seq,
            epoch: head.epoch,
            shape: head.shape,
            newestMigration: migrations.applied,
            migrations: applied.map((record) => text(record, 'name')),
            counts: counts
              ? {
                  rows: whole(counts, 'rows'),
                  commands: whole(counts, 'commands'),
                  sessions: whole(counts, 'sessions'),
                  accounts: whole(counts, 'accounts'),
                  files: whole(counts, 'files'),
                }
              : null,
          },
          ...upgrades.map((record) => ({
            type: 'upgrade',
            name: text(record, 'name'),
            appliedAt: iso(record.applied_at),
            seq: record.seq === null ? null : whole(record, 'seq'),
          })),
        ],
      }
    }
    let records: Row[]
    let shaped: unknown[]
    let last: string | null = null
    if (part === 'rows') {
      const [resource = '', key = ''] = after === undefined ? [] : (JSON.parse(after) as string[])
      records = await tx.query(
        `SELECT resource, key, data, seq FROM store_rows
         WHERE NOT gone AND (resource, key) > ($1::text, $2::text)
         ORDER BY resource, key LIMIT $3::integer`,
        [resource, key, pageSize],
      )
      shaped = records.map((record) => ({
        type: 'row',
        resource: text(record, 'resource'),
        key: text(record, 'key'),
        seq: whole(record, 'seq'),
        /* The text as stored, not parsed: what comes back in is byte for byte what went out. */
        data: text(record, 'data'),
      }))
      const final = records.at(-1)
      if (final) last = JSON.stringify([text(final, 'resource'), text(final, 'key')])
    } else if (part === 'commands') {
      records = await tx.query(
        `SELECT seq, command_id, name, actor, at, body, minted, request_id, duration_ms, channel, client
         FROM store_commands WHERE seq > $1::bigint ORDER BY seq LIMIT $2::integer`,
        [Number(after ?? 0), pageSize],
      )
      shaped = records.map((record) => ({
        type: 'command',
        seq: whole(record, 'seq'),
        commandId: text(record, 'command_id'),
        name: text(record, 'name'),
        actor: textOrNull(record, 'actor'),
        at: iso(record.at),
        body: text(record, 'body'),
        minted: text(record, 'minted'),
        requestId: textOrNull(record, 'request_id'),
        durationMs: record.duration_ms === null ? null : whole(record, 'duration_ms'),
        channel: textOrNull(record, 'channel'),
        client: textOrNull(record, 'client'),
      }))
      const final = records.at(-1)
      if (final) last = String(whole(final, 'seq'))
    } else if (part === 'sessions') {
      records = await tx.query(
        `SELECT token_hash, player_id, created_at FROM store_sessions
         WHERE token_hash > $1 ORDER BY token_hash LIMIT $2::integer`,
        [after ?? '', pageSize],
      )
      shaped = records.map((record) => ({
        type: 'session',
        tokenHash: text(record, 'token_hash'),
        playerId: text(record, 'player_id'),
        createdAt: iso(record.created_at),
      }))
      const final = records.at(-1)
      if (final) last = text(final, 'token_hash')
    } else if (part === 'accounts') {
      records = await accountsAfter(tx, after ?? '')
      shaped = records.map((record) => ({
        type: 'account',
        id: text(record, 'id'),
        name: text(record, 'name'),
        email: text(record, 'email'),
        emailVerified: record.email_verified === true,
        image: textOrNull(record, 'image'),
        createdAt: iso(record.created_at),
        updatedAt: iso(record.updated_at),
        /* Not read since P3c (P3d drops the column): kept in the format for the release before. */
        playerId: null,
        personId: textOrNull(record, 'person_id'),
        providers: z.array(ProviderAccount).parse(JSON.parse(text(record, 'providers'))),
        grants: z.array(Grant).parse(JSON.parse(text(record, 'grants'))),
      }))
      const final = records.at(-1)
      if (final) last = text(final, 'id')
    } else {
      /* The bytes are asked for one file at a time (`exportedFile`). */
      records = await tx.query(
        `SELECT id, content_type, octet_length(bytes) AS size FROM store_files
         WHERE id > $1 ORDER BY id LIMIT $2::integer`,
        [after ?? '', pageSize],
      )
      shaped = records.map((record) => ({
        type: 'file',
        id: text(record, 'id'),
        contentType: text(record, 'content_type'),
        size: whole(record, 'size'),
      }))
      const final = records.at(-1)
      if (final) last = text(final, 'id')
    }
    return { seq: head.seq, next: records.length < pageSize ? null : last, records: shaped }
  })
}

/* ---- Import: into a store that holds nothing ---- */

/** Which import a piece belongs to: the export's own identity, so the same file resumes. */
const ImportName = z.string().min(1).max(200)

/* Its ways in: ids only, never a token. */
const ProviderAccount = z.object({
  id: z.string().min(1),
  accountId: z.string().min(1),
  providerId: z.string().min(1),
  createdAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value).toISOString()),
  updatedAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value).toISOString()),
})

/**
 * An agent's grant (`oauth.ts`): the consent row and the OAuth client it is
 * to, each as its table holds it (a client secret only as its hash). Tokens
 * stay behind: a restored grant gets new ones at the connector's next
 * sign-in, without asking the person again.
 */
const Grant = z.object({
  consent: z.looseObject({ client_id: z.string().min(1) }),
  client: z.looseObject({ client_id: z.string().min(1) }),
})

const Meta = z.object({
  /* An export without accounts (1) still loads: it had none to carry. */
  format: z.number().int().min(1).max(exportFormat),
  seq: z.number().int().min(0),
  shape: z.number().int().min(1),
})
const Upgrade = z.object({
  name: z.string().min(1),
  appliedAt: z.iso.datetime(),
  seq: z.number().int().nullable(),
})
const StoredRow = z.object({
  resource: z.string().min(1),
  key: z.string(),
  seq: z.number().int(),
  data: z.string(),
})
const Command = z.object({
  seq: z.number().int(),
  commandId: z.string(),
  name: z.string(),
  actor: z.string().nullable(),
  at: z.iso.datetime(),
  body: z.string(),
  minted: z.string(),
  requestId: z.string().nullable(),
  durationMs: z.number().int().nullable(),
  /* Absent in an export from before package 5: stored empty. */
  channel: z.enum(['web', 'operator', 'agent']).nullable().default(null),
  client: z.string().max(100).nullable().default(null),
})
const Session = z.object({
  tokenHash: z.string().min(1),
  playerId: z.string().min(1),
  createdAt: z.iso.datetime(),
})

const Account = z.object({
  id: z.string().min(1),
  name: z.string(),
  email: z.string().min(1),
  emailVerified: z.boolean(),
  image: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  /* The old shape's actor: read only to name the Person of an export made before C24.14. */
  playerId: z.string().nullable().default(null),
  /* Absent from an export made before Person and Player (C24.14). */
  personId: z.string().nullable().default(null),
  providers: z.array(ProviderAccount).max(20),
  /* Absent from an export of format 2. */
  grants: z.array(Grant).max(100).default([]),
})

export const ImportBody = z.discriminatedUnion('part', [
  z.object({ part: z.literal('begin'), import: ImportName, meta: Meta }),
  z.object({ part: z.literal('rows'), import: ImportName, records: z.array(StoredRow).max(2000) }),
  z.object({
    part: z.literal('commands'),
    import: ImportName,
    records: z.array(Command).max(2000),
  }),
  z.object({
    part: z.literal('sessions'),
    import: ImportName,
    records: z.array(Session).max(5000),
  }),
  z.object({
    part: z.literal('accounts'),
    import: ImportName,
    records: z.array(Account).max(2000),
  }),
  z.object({
    part: z.literal('finish'),
    import: ImportName,
    meta: Meta,
    upgrades: z.array(Upgrade),
  }),
  /* Give up an import that cannot be finished: what it loaded is removed. */
  z.object({ part: z.literal('abandon') }),
])
export type ImportBody = z.infer<typeof ImportBody>

/** Why an import is refused, for the operator. */
export class ImportRefused extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ImportRefused'
  }
}

/**
 * An import writes only while the store's head is 0: a store nobody has
 * written to. `begin` marks the store with the import's name
 * (`store_meta.importing`), and from then until `finish` or `abandon` every
 * other write is refused (`Importing` in `store.ts`), so nothing can arrive
 * between two pieces. Every piece takes the write lock, as a write does.
 * Returns the import under way, if any.
 */
async function stillEmpty(tx: Queryable): Promise<string | null> {
  await tx.query('SELECT pg_advisory_xact_lock($1::bigint)', [writeLock])
  const [head] = await tx.query('SELECT seq, importing FROM store_meta WHERE id = 1 FOR UPDATE')
  if (!head) throw new Error('The store was not set up')
  if (whole(head, 'seq') !== 0) {
    throw new ImportRefused('This store has been written to: an import goes into an empty one')
  }
  return textOrNull(head, 'importing')
}

/** A piece belongs to the import that began: never to another file's. */
function sameImport(underWay: string | null, name: string): void {
  if (underWay === null) {
    throw new ImportRefused('No import has begun here: the first piece is "begin"')
  }
  if (underWay !== name) {
    throw new ImportRefused(
      'Another import is loading this store: finish it with the same file, or abandon it (backend.mjs import --abandon)',
    )
  }
}

function readable(meta: z.infer<typeof Meta>): void {
  if (meta.shape > rowShape.reads) {
    throw new ImportRefused(
      `The export's rows are of shape ${String(meta.shape)}; this build reads up to ${String(rowShape.reads)}`,
    )
  }
}

/** Insert `records` as one statement, whatever their number. */
async function insertAll(
  tx: Queryable,
  statement: string,
  records: readonly Record<string, Param>[],
): Promise<void> {
  if (records.length > 0) await tx.query(statement, [JSON.stringify(records)])
}

/**
 * One piece of an import. Every piece is one transaction and sending one again
 * is harmless, so an import that stopped half way (a crash, a lost connection)
 * is run again from the same file and picks up; `abandon` empties what it
 * loaded instead.
 */
export async function importPart(body: ImportBody): Promise<{ stored: number }> {
  return await database().transaction(async (tx) => {
    const underWay = await stillEmpty(tx)
    if (body.part === 'abandon') {
      if (underWay === null) throw new ImportRefused('No import is under way here')
      /* Everything in these tables came from the import: `begin` found them empty. */
      for (const table of [
        'store_rows',
        'store_commands',
        'store_sessions',
        'store_files',
        'store_upgrades',
        /* Its provider accounts go with each one (`ON DELETE CASCADE`). */
        'auth_user',
      ]) {
        await tx.query(`DELETE FROM ${table}`)
      }
      await tx.query('UPDATE store_meta SET importing = NULL WHERE id = 1')
      return { stored: 0 }
    }
    if (body.part === 'begin') {
      readable(body.meta)
      /* The same file again: it resumes. */
      if (underWay !== null) {
        sameImport(underWay, body.import)
        return { stored: 0 }
      }
      const [found] = await tx.query(
        `SELECT (SELECT count(*) FROM store_rows) + (SELECT count(*) FROM store_commands)
              + (SELECT count(*) FROM store_sessions) + (SELECT count(*) FROM store_files)
              + (SELECT count(*) FROM auth_user) AS held`,
      )
      if (found && whole(found, 'held') > 0) {
        throw new ImportRefused(
          'This store already holds rows, commands, sessions, accounts or files: an import goes into an empty one',
        )
      }
      await tx.query('UPDATE store_meta SET importing = $1 WHERE id = 1', [body.import])
      return { stored: 0 }
    }
    sameImport(underWay, body.import)
    if (body.part === 'rows') {
      await insertAll(
        tx,
        `INSERT INTO store_rows (resource, key, data, gone, seq)
         SELECT x.resource, x.key, x.data, false, x.seq
         FROM json_to_recordset(($1::text)::json) AS x(resource text, key text, data text, seq bigint)
         ON CONFLICT (resource, key) DO UPDATE SET data = EXCLUDED.data, seq = EXCLUDED.seq`,
        body.records,
      )
      return { stored: body.records.length }
    }
    if (body.part === 'commands') {
      await insertAll(
        tx,
        `INSERT INTO store_commands
           (seq, command_id, name, actor, at, body, minted, request_id, duration_ms, channel, client)
         SELECT x.seq, x."commandId", x.name, x.actor, x.at, x.body, x.minted, x."requestId", x."durationMs",
           x.channel, x.client
         FROM json_to_recordset(($1::text)::json) AS x(seq bigint, "commandId" text, name text, actor text,
           at timestamptz, body text, minted text, "requestId" text, "durationMs" integer,
           channel text, client text)
         ON CONFLICT (seq) DO NOTHING`,
        body.records,
      )
      return { stored: body.records.length }
    }
    if (body.part === 'sessions') {
      await insertAll(
        tx,
        `INSERT INTO store_sessions (token_hash, player_id, created_at)
         SELECT x."tokenHash", x."playerId", x."createdAt"
         FROM json_to_recordset(($1::text)::json) AS x("tokenHash" text, "playerId" text, "createdAt" timestamptz)
         ON CONFLICT (token_hash) DO NOTHING`,
        body.records,
      )
      return { stored: body.records.length }
    }
    if (body.part === 'accounts') {
      await insertAll(
        tx,
        `INSERT INTO auth_user
           (id, name, email, email_verified, image, created_at, updated_at, person_id)
         SELECT x.id, x.name, x.email, x."emailVerified", x.image, x."createdAt", x."updatedAt",
           x."personId"
         FROM json_to_recordset(($1::text)::json) AS x(id text, name text, email text,
           "emailVerified" boolean, image text, "createdAt" timestamptz, "updatedAt" timestamptz,
           "personId" text)
         ON CONFLICT (id) DO NOTHING`,
        body.records.map((account) => ({
          id: account.id,
          name: account.name,
          email: account.email,
          emailVerified: account.emailVerified,
          image: account.image,
          createdAt: account.createdAt,
          updatedAt: account.updatedAt,
          /* An export from before P2 names only the player, which its fold made the Person's id. */
          personId: account.personId ?? account.playerId,
        })),
      )
      await insertAll(
        tx,
        `INSERT INTO auth_account (id, account_id, provider_id, user_id, created_at, updated_at)
         SELECT x.id, x."accountId", x."providerId", x."userId", x."createdAt", x."updatedAt"
         FROM json_to_recordset(($1::text)::json) AS x(id text, "accountId" text, "providerId" text,
           "userId" text, "createdAt" timestamptz, "updatedAt" timestamptz)
         ON CONFLICT (id) DO NOTHING`,
        body.records.flatMap((account) =>
          account.providers.map((provider) => ({ ...provider, userId: account.id })),
        ),
      )
      /* The clients first (a grant points at one), each column as it was; a grant is always its account's. */
      const grants = body.records.flatMap((account) =>
        account.grants
          .filter((grant) => grant.consent.client_id === grant.client.client_id)
          .map((grant) => ({ ...grant, consent: { ...grant.consent, user_id: account.id } })),
      )
      if (grants.length > 0) {
        await tx.query(
          `INSERT INTO auth_oauth_client
           SELECT * FROM json_populate_recordset(null::auth_oauth_client, ($1::text)::json)
           ON CONFLICT DO NOTHING`,
          /*
           * Without its owner: `user_id` is the account that registered it
           * while signed in (none of the ways this app registers), and that
           * account may come in a later page, which would break the key.
           */
          [JSON.stringify(grants.map((grant) => ({ ...grant.client, user_id: null })))],
        )
        await tx.query(
          `INSERT INTO auth_oauth_consent
           SELECT * FROM json_populate_recordset(null::auth_oauth_consent, ($1::text)::json)
           ON CONFLICT DO NOTHING`,
          [JSON.stringify(grants.map((grant) => grant.consent))],
        )
      }
      return { stored: body.records.length }
    }
    readable(body.meta)
    await insertAll(
      tx,
      `INSERT INTO store_upgrades (name, applied_at, seq)
       SELECT x.name, x."appliedAt", x.seq
       FROM json_to_recordset(($1::text)::json) AS x(name text, "appliedAt" timestamptz, seq bigint)
       ON CONFLICT (name) DO NOTHING`,
      body.upgrades,
    )
    /* A new epoch: an instance that read this database while it was empty reads it again. */
    await tx.query(
      `UPDATE store_meta
       SET seq = $1::bigint, shape = GREATEST(shape, $2::integer), epoch = $3, importing = NULL
       WHERE id = 1`,
      [body.meta.seq, body.meta.shape, randomUUID()],
    )
    return { stored: body.upgrades.length }
  })
}

/** One file of an import: its bytes as they were exported. */
export async function importFile(
  name: string,
  id: string,
  contentType: string,
  bytes: ArrayBuffer,
): Promise<void> {
  await database().transaction(async (tx) => {
    sameImport(await stillEmpty(tx), name)
    await tx.query(
      `INSERT INTO store_files (id, content_type, bytes) VALUES ($1, $2, decode($3, 'base64'))
       ON CONFLICT (id) DO NOTHING`,
      [id, contentType, Buffer.from(bytes).toString('base64')],
    )
  })
}
