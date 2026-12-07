import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { migrationState } from './migrations'
import { database, text, textOrNull, whole, type Param, type Queryable, type Row } from './sql'
import { rowShape } from './store'

/*
 * The way out of this store and back in: everything a person made, in pieces
 * small enough for one answer each (a serverless function answers a few
 * megabytes at most), put together by `scripts/backend.mjs export` as one
 * line of JSON per record and loaded by `backend.mjs import`.
 *
 * What is in it: every row that exists (as the exact text stored), the command
 * log, the uploaded files, the sign-in sessions (hashes only), which row
 * upgrades ran, and the store's head, shape and migrations. What is not: rows
 * that were removed, the change feed, and `store_events` (30 days of
 * diagnostics, about a deployment and not about anyone's data).
 *
 * Every piece says where the store's head was when it was read. The script
 * starts over when the head moved between two pieces, so an export is one
 * moment of the store.
 */

/** Bump when a record's fields change in a way an older `import` cannot read. */
export const exportFormat = 1

const pageSize = 500

function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : new Date(String(value)).toISOString()
}

async function headOf(db: Queryable): Promise<{ seq: number; epoch: string; shape: number }> {
  const [head] = await db.query('SELECT seq, epoch, shape FROM store_meta WHERE id = 1')
  if (!head) throw new Error('The store was not set up')
  return { seq: whole(head, 'seq'), epoch: text(head, 'epoch'), shape: whole(head, 'shape') }
}

export type ExportPart = 'meta' | 'rows' | 'commands' | 'sessions' | 'files'

export function isExportPart(value: string): value is ExportPart {
  return ['meta', 'rows', 'commands', 'sessions', 'files'].includes(value)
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
        `SELECT seq, command_id, name, actor, at, body, minted, request_id, duration_ms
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

const Meta = z.object({
  format: z.literal(exportFormat),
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
})
const Session = z.object({
  tokenHash: z.string().min(1),
  playerId: z.string().min(1),
  createdAt: z.iso.datetime(),
})

export const ImportBody = z.discriminatedUnion('part', [
  z.object({ part: z.literal('begin'), meta: Meta }),
  z.object({ part: z.literal('rows'), records: z.array(StoredRow).max(2000) }),
  z.object({ part: z.literal('commands'), records: z.array(Command).max(2000) }),
  z.object({ part: z.literal('sessions'), records: z.array(Session).max(5000) }),
  z.object({ part: z.literal('finish'), meta: Meta, upgrades: z.array(Upgrade) }),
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
 * written to. `finish` moves the head, which ends the import for good.
 */
async function stillEmpty(tx: Queryable): Promise<void> {
  const [head] = await tx.query('SELECT seq FROM store_meta WHERE id = 1 FOR UPDATE')
  if (!head) throw new Error('The store was not set up')
  if (whole(head, 'seq') !== 0) {
    throw new ImportRefused('This store has been written to: an import goes into an empty one')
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

/** One piece of an import. Every piece is one transaction; sending one again is harmless. */
export async function importPart(body: ImportBody): Promise<{ stored: number }> {
  return await database().transaction(async (tx) => {
    await stillEmpty(tx)
    if (body.part === 'begin') {
      readable(body.meta)
      const [found] = await tx.query(
        `SELECT (SELECT count(*) FROM store_rows) + (SELECT count(*) FROM store_commands)
              + (SELECT count(*) FROM store_sessions) + (SELECT count(*) FROM store_files) AS held`,
      )
      if (found && whole(found, 'held') > 0) {
        throw new ImportRefused(
          'This store already holds rows, commands, sessions or files: an import goes into an empty one',
        )
      }
      return { stored: 0 }
    }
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
           (seq, command_id, name, actor, at, body, minted, request_id, duration_ms)
         SELECT x.seq, x."commandId", x.name, x.actor, x.at, x.body, x.minted, x."requestId", x."durationMs"
         FROM json_to_recordset(($1::text)::json) AS x(seq bigint, "commandId" text, name text, actor text,
           at timestamptz, body text, minted text, "requestId" text, "durationMs" integer)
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
      `UPDATE store_meta SET seq = $1::bigint, shape = GREATEST(shape, $2::integer), epoch = $3
       WHERE id = 1`,
      [body.meta.seq, body.meta.shape, randomUUID()],
    )
    return { stored: body.upgrades.length }
  })
}

/** One file of an import: its bytes as they were exported. */
export async function importFile(
  id: string,
  contentType: string,
  bytes: ArrayBuffer,
): Promise<void> {
  await database().transaction(async (tx) => {
    await stillEmpty(tx)
    await tx.query(
      `INSERT INTO store_files (id, content_type, bytes) VALUES ($1, $2, decode($3, 'base64'))
       ON CONFLICT (id) DO NOTHING`,
      [id, contentType, Buffer.from(bytes).toString('base64')],
    )
  })
}
