import { randomUUID } from 'node:crypto'
import { resourceNames, resources, rowKey, type ResourceName, type Row } from '@repo/domain'
import type * as Mocks from '@repo/mocks'
import {
  type ApiResponse,
  type Db,
  type FileStore,
  type MockBackend,
  type StoredFile,
} from '@repo/mocks'
import { currentRequest, elapsed, note, noteLockWait } from './context'
import { database, text, textOrNull, whole, type Queryable } from './sql'

/*
 * The first real store: the contract's rows in Postgres, and the rules of
 * `@repo/mocks` run against them, one command at a time.
 *
 * A command takes one lock for the whole database, reads what other instances
 * wrote, runs the same handler the prototype runs on a private copy of the
 * rows, and writes what the handler changed, all in one transaction. A refusal
 * or an error writes nothing. This is the throwaway part (architecture.md
 * section 10): it holds for one group and falls over long before many, which
 * is when the typed schema and scoped reads of section 8 replace it.
 */

/** Rows by resource, then by key. Beside the contract's resources, the three kinds below. */
type Tables = Map<string, Map<string, unknown>>

/** What the prototype kept beside its tables, stored here as rows of their own. */
const processedTable = '_processed'
const removedTable = '_removed'
const deletedTable = '_deleted'

/**
 * What this instance has read so far. It moves forward only through `catchUp`,
 * never by a command's own writes, so two requests can never disagree about it.
 */
const cache = {
  rows: new Map() as Tables,
  /** The stored text of every row in `rows`, to tell what a command changed. */
  json: new Map<string, Map<string, string>>(),
  seq: 0,
}

function tableOf<Value>(tables: Map<string, Map<string, Value>>, name: string): Map<string, Value> {
  let table = tables.get(name)
  if (!table) {
    table = new Map()
    tables.set(name, table)
  }
  return table
}

function isResource(name: string): name is ResourceName {
  return name in resources
}

/* One request at a time touches the cache: a read in the middle of a catch-up would see half of it. */
let last: Promise<unknown> = Promise.resolve()

function exclusive<Result>(work: () => Promise<Result>): Promise<Result> {
  const run = last.then(work, work)
  last = run.catch(() => undefined)
  return run
}

/** Take in every row written since this instance last looked. */
async function catchUp(db: Queryable): Promise<void> {
  const records = await db.query(
    'SELECT resource, key, data, seq FROM store_rows WHERE seq > $1::bigint',
    [cache.seq],
  )
  for (const record of records) {
    const resource = text(record, 'resource')
    const key = text(record, 'key')
    const data = textOrNull(record, 'data')
    if (data === null) {
      tableOf(cache.rows, resource).delete(key)
      tableOf(cache.json, resource).delete(key)
    } else {
      tableOf(cache.rows, resource).set(key, JSON.parse(data))
      tableOf(cache.json, resource).set(key, data)
    }
    cache.seq = Math.max(cache.seq, whole(record, 'seq'))
  }
}

/**
 * The prototype's storage interface over a set of tables. The casts are the
 * same ones `createDb` makes: a table only ever holds rows of its resource,
 * which `changesOf` checks against the contract before anything is stored.
 */
function dbOver(tables: Tables): Db {
  return {
    rows<Name extends ResourceName>(name: Name) {
      return [...tableOf(tables, name).values()] as Row<Name>[]
    },
    get<Name extends ResourceName>(name: Name, key: string) {
      return tableOf(tables, name).get(key) as Row<Name> | undefined
    },
    put(name, row) {
      tableOf(tables, name).set(rowKey(name, row), row)
    },
    remove(name, key) {
      tableOf(tables, name).delete(key)
    },
    wasProcessed: (commandId) => tableOf(tables, processedTable).has(commandId),
    markProcessed(commandId) {
      tableOf(tables, processedTable).set(commandId, {})
    },
    archiveMembership(membership) {
      tableOf(tables, removedTable).set(membership.id, membership)
    },
    archivedMembership: (id) =>
      tableOf(tables, removedTable).get(id) as ReturnType<Db['archivedMembership']>,
    deletions: () => [...tableOf(tables, deletedTable).values()] as ReturnType<Db['deletions']>,
    deletion: (kind, id) =>
      tableOf(tables, deletedTable).get(`${kind}:${id}`) as ReturnType<Db['deletion']>,
    markDeleted(deletion) {
      tableOf(tables, deletedTable).set(`${deletion.kind}:${deletion.id}`, deletion)
    },
    unmarkDeleted(kind, id) {
      tableOf(tables, deletedTable).delete(`${kind}:${id}`)
    },
    /* Every request starts from `catchUp`, and a command's writes are stored by `changesOf`. */
    sync() {
      /* Nothing to take in: `catchUp` did. */
    },
    commit() {
      /* Nothing to save here: `write` stores the difference. */
    },
  }
}

/** A copy of everything, for a handler to change as it likes. */
function privateCopy(): Tables {
  const copy: Tables = new Map()
  for (const [resource, table] of cache.json) {
    const rows = tableOf(copy, resource)
    for (const [key, data] of table) rows.set(key, JSON.parse(data))
  }
  return copy
}

type Change = { resource: string; key: string; data: string | null }

/**
 * A row as it is stored: parsed by its contract schema, so defaults are in and
 * what the contract does not know is out, exactly as a client will read it.
 */
function stored(resource: string, row: unknown): string {
  if (!isResource(resource)) return JSON.stringify(row)
  const parsed = resources[resource].safeParse(row)
  if (!parsed.success) {
    throw new Error(`A row of ${resource} breaks the contract: ${parsed.error.message}`)
  }
  return JSON.stringify(parsed.data)
}

/** What differs between a handler's copy and what is stored. */
function changesOf(copy: Tables): Change[] {
  const changes: Change[] = []
  for (const [resource, table] of copy) {
    const known = cache.json.get(resource)
    for (const [key, row] of table) {
      const before = known?.get(key)
      if (before !== undefined && JSON.stringify(row) === before) continue
      const data = stored(resource, row)
      if (data !== before) changes.push({ resource, key, data })
    }
  }
  for (const [resource, known] of cache.json) {
    const table = copy.get(resource)
    for (const key of known.keys()) {
      if (!table?.has(key)) changes.push({ resource, key, data: null })
    }
  }
  return changes
}

function bytesOf(encoded: string): ArrayBuffer {
  const buffer = Buffer.from(encoded, 'base64')
  const bytes = new ArrayBuffer(buffer.byteLength)
  new Uint8Array(bytes).set(buffer)
  return bytes
}

async function fileFrom(db: Queryable, id: string): Promise<StoredFile | undefined> {
  const [record] = await db.query(
    `SELECT content_type, encode(bytes, 'base64') AS bytes FROM store_files WHERE id = $1`,
    [id],
  )
  if (!record) return undefined
  return { contentType: text(record, 'content_type'), bytes: bytesOf(text(record, 'bytes')) }
}

/** Uploaded bytes, written in the same transaction as the row that names them. */
function filesIn(db: Queryable): FileStore {
  return {
    async put(id, file) {
      await db.query(
        `INSERT INTO store_files (id, content_type, bytes)
         VALUES ($1, $2, decode($3, 'base64'))
         ON CONFLICT (id) DO NOTHING`,
        [id, file.contentType, Buffer.from(file.bytes).toString('base64')],
      )
    },
    get: (id) => fileFrom(db, id),
  }
}

/** Loaded on demand, like everywhere else the prototype's rules are used by value. */
async function rules(): Promise<typeof Mocks> {
  return await import('@repo/mocks')
}

/** One lock for every write: commands are applied one at a time, in the order they arrive. */
const writeLock = 734_211

/** A command as it arrived, for the log. */
export type Arrival = { commandId: string; name: string; actor: string | null; body: string }

/**
 * Run `work` as the only writer, on a private copy, and store what it changed.
 * Anything but a 204 stores nothing.
 */
async function write(
  origin: string | null,
  arrival: Arrival | undefined,
  work: (
    backend: MockBackend,
    db: Db,
    publish: (names: readonly ResourceName[]) => void,
  ) => ApiResponse | Promise<ApiResponse>,
): Promise<ApiResponse> {
  const { createMockBackend } = await rules()
  /* Read once, here: what runs inside the driver's callbacks may not see it. */
  const request = currentRequest()
  /* Waiting counts both the line of this instance's requests and the lock across instances. */
  const asked = performance.now()
  /* What this write stored: told only once it committed, so a rolled-back write reports none. */
  const stored = { seq: 0, rows: 0 }
  const response = await exclusive(() =>
    database().transaction(async (tx) => {
      await tx.query('SELECT pg_advisory_xact_lock($1::bigint)', [writeLock])
      noteLockWait(performance.now() - asked)
      await catchUp(tx)
      const copy = privateCopy()
      const db = dbOver(copy)
      const changed = new Set<ResourceName>()
      const minted: string[] = []
      const at = new Date()
      function publish(names: readonly ResourceName[]) {
        for (const name of names) changed.add(name)
      }
      const backend = createMockBackend({
        db,
        now: () => at,
        newId() {
          const id = randomUUID()
          minted.push(id)
          return id
        },
        signals: { publish },
        files: filesIn(tx),
      })
      const response = await work(backend, db, publish)
      if (response.status !== 204) return response
      const changes = changesOf(copy)
      if (changes.length === 0) return response
      const [head] = await tx.query(
        'UPDATE store_meta SET seq = seq + 1 WHERE id = 1 RETURNING seq',
      )
      if (!head) throw new Error('The store was not set up')
      const seq = whole(head, 'seq')
      stored.seq = seq
      stored.rows = changes.length
      await tx.query(
        `INSERT INTO store_rows (resource, key, data, gone, seq)
         SELECT x.r, x.k, x.d, x.d IS NULL, $2::bigint
         FROM json_to_recordset($1::json) AS x(r text, k text, d text)
         ON CONFLICT (resource, key)
         DO UPDATE SET data = EXCLUDED.data, gone = EXCLUDED.gone, seq = EXCLUDED.seq`,
        [
          JSON.stringify(
            changes.map((change) => ({ r: change.resource, k: change.key, d: change.data })),
          ),
          seq,
        ],
      )
      await tx.query(
        'INSERT INTO store_changes (seq, origin, resources) VALUES ($1::bigint, $2, $3)',
        [seq, origin, JSON.stringify([...changed])],
      )
      if (arrival) {
        await tx.query(
          `INSERT INTO store_commands
             (seq, command_id, name, actor, at, body, minted, request_id, duration_ms)
           VALUES ($1::bigint, $2, $3, $4, $5::timestamptz, $6, $7, $8, $9::integer)`,
          [
            seq,
            arrival.commandId,
            arrival.name,
            arrival.actor,
            at.toISOString(),
            arrival.body,
            JSON.stringify(minted),
            request?.requestId ?? null,
            /* Until it was stored: the commit and the answer come after. */
            request === undefined ? null : elapsed(request),
          ],
        )
      }
      return response
    }),
  )
  if (stored.rows > 0) note({ changeSeq: stored.seq, rowsChanged: stored.rows })
  return response
}

/** `POST /api/v1/commands/{name}`: the prototype's handler, stored for real. */
export function execute(
  name: string,
  body: unknown,
  actor: string | null,
  origin: string | null,
  commandId: string,
): Promise<ApiResponse> {
  return write(origin, { commandId, name, actor, body: JSON.stringify(body) }, (backend) =>
    backend.execute(name, body, actor),
  )
}

/** An upload: the bytes and the row that names them, together. */
export function upload(
  origin: string | null,
  work: (backend: MockBackend) => Promise<ApiResponse>,
): Promise<ApiResponse> {
  return write(origin, undefined, work)
}

/** A change made by the operator, outside any command. `work` returns the resources it changed. */
export async function operate(work: (db: Db) => readonly ResourceName[]): Promise<void> {
  await write(null, undefined, (_backend, db, publish) => {
    publish(work(db))
    return { status: 204 }
  })
}

let reader: MockBackend | undefined

/** Reads what is stored now. `seq` is how far this answer goes, for the change feed. */
export async function read<Result>(
  work: (backend: MockBackend, db: Db) => Result,
): Promise<{ result: Result; seq: number }> {
  const { createMockBackend } = await rules()
  return exclusive(async () => {
    await catchUp(database())
    const db = dbOver(cache.rows)
    reader ??= createMockBackend({ db, now: () => new Date(), newId: randomUUID })
    return { result: work(reader, db), seq: cache.seq }
  })
}

/** A stored file's bytes. */
export function readFile(id: string): Promise<StoredFile | undefined> {
  return fileFrom(database(), id)
}

function names(encoded: string): ResourceName[] {
  const parsed: unknown = JSON.parse(encoded)
  return Array.isArray(parsed)
    ? parsed.filter((name): name is ResourceName => typeof name === 'string' && isResource(name))
    : []
}

/**
 * What changed after `since`, made by anyone but `origin`: resource names, never
 * data. A caller that names no origin hears of every change, the operator's
 * included. A cursor ahead of the store (it was replaced) means everything changed.
 */
export async function changesSince(
  since: number | undefined,
  origin: string | null,
): Promise<{ seq: number; changed: ResourceName[] }> {
  const records = await database().query(
    `SELECT m.seq AS head, c.resources
     FROM store_meta m
     LEFT JOIN store_changes c
       ON c.seq > $1::bigint AND ($2::text IS NULL OR c.origin IS DISTINCT FROM $2::text)
     WHERE m.id = 1`,
    [since ?? Number.MAX_SAFE_INTEGER, origin],
  )
  const [first] = records
  if (!first) throw new Error('The store was not set up')
  const seq = whole(first, 'head')
  if (since !== undefined && since > seq) return { seq, changed: [...resourceNames] }
  const changed = new Set<ResourceName>()
  for (const record of records) {
    const resourcesChanged = textOrNull(record, 'resources')
    if (resourcesChanged !== null) for (const name of names(resourcesChanged)) changed.add(name)
  }
  return { seq, changed: [...changed] }
}

/** Every row, as stored: the lossless way out of this store. */
export async function exportAll(): Promise<{
  seq: number
  rows: { resource: string; key: string; row: unknown }[]
  commands: unknown[]
}> {
  const db = database()
  const [head] = await db.query('SELECT seq FROM store_meta WHERE id = 1')
  const rows = await db.query(
    'SELECT resource, key, data FROM store_rows WHERE NOT gone ORDER BY resource, key',
  )
  const applied = await db.query(
    'SELECT seq, command_id, name, actor, at, body, minted FROM store_commands ORDER BY seq',
  )
  return {
    seq: head ? whole(head, 'seq') : 0,
    rows: rows.map((record) => ({
      resource: text(record, 'resource'),
      key: text(record, 'key'),
      row: JSON.parse(text(record, 'data')) as unknown,
    })),
    commands: applied.map((record) => ({
      seq: whole(record, 'seq'),
      commandId: text(record, 'command_id'),
      name: text(record, 'name'),
      actor: textOrNull(record, 'actor'),
      at: record.at instanceof Date ? record.at.toISOString() : String(record.at),
      body: JSON.parse(text(record, 'body')) as unknown,
      minted: JSON.parse(text(record, 'minted')) as unknown,
    })),
  }
}
