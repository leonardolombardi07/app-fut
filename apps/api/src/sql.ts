import { AsyncLocalStorage } from 'node:async_hooks'
import type * as Pglite from '@electric-sql/pglite'
import postgres from 'postgres'
import { currentRequest, notePoolWait, noteQuery, writeLine } from './context'

/*
 * The one connection to Postgres. Server only: reached through a dynamic
 * import from a route's server handler, never from code the browser loads.
 *
 * Every statement is plain text with numbered parameters, cast in the SQL
 * itself, so nothing depends on how the driver guesses a parameter's type.
 * One cast is never made on a parameter directly: `$1::json`. The `postgres`
 * driver encodes a `json` parameter itself, so text that is already JSON
 * arrives as a JSON string of it; write `($1::text)::json` (seen on Neon:
 * "cannot call json_to_recordset on a scalar"; PGlite takes either).
 */

/** A value sent as a statement's parameter. */
export type Param = string | number | boolean | null

/** One answer row, columns by name. */
export type Row = Readonly<Record<string, unknown>>

/** Runs statements, either on its own or inside a transaction. */
export type Queryable = {
  query: (text: string, params?: readonly Param[]) => Promise<Row[]>
}

/** A statement slower than this writes a line of its own: slow queries are visible. */
const slowMs = 250

/** Run a statement, counting it and its time into the request being answered. */
async function timed(statement: string, run: () => Promise<Row[]>): Promise<Row[]> {
  const started = performance.now()
  try {
    return await run()
  } finally {
    const ms = performance.now() - started
    noteQuery(ms)
    if (ms > slowMs) {
      writeLine({
        level: 'warn',
        event: 'db.slow',
        requestId: currentRequest()?.requestId,
        ms: Math.round(ms),
        /* The first words only: never a parameter, which can be someone's data. */
        statement: statement.replace(/\s+/g, ' ').trim().slice(0, 80),
      })
    }
  }
}

export type Database = Queryable & {
  /**
   * Everything `work` runs commits together, or not at all when it throws.
   * `snapshot`: every statement sees the store at one moment, and none may
   * write; set as the transaction begins, so it costs no round trip of its own.
   */
  transaction: <Result>(
    work: (tx: Queryable) => Promise<Result>,
    mode?: 'snapshot',
  ) => Promise<Result>
}

/**
 * How a read-only snapshot begins (`BEGIN` options, or `SET TRANSACTION` as
 * its first statement). Modes apart by a space, which Postgres reads as by a
 * comma: the driver keeps only letters and spaces of what `BEGIN` carries.
 */
export const snapshotMode = 'ISOLATION LEVEL REPEATABLE READ READ ONLY'

/** Raised when the server was started without what it needs to store data. */
export class NotConfigured extends Error {
  constructor(what: string) {
    super(`${what} is not set`)
    this.name = 'NotConfigured'
  }
}

let opened: Database | undefined

function open(url: string): Database {
  const sql = postgres(url, {
    /* A pooled endpoint hands each transaction a different connection: nothing may be prepared. */
    prepare: false,
    /*
     * Fluid compute answers several requests in one instance, and the typed
     * store runs writes to different groups at once: each holds a connection
     * until it commits, and reads arriving together share one more.
     */
    max: 5,
    idle_timeout: 20,
    connect_timeout: 10,
    onnotice() {
      /* "relation already exists, skipping" from the setup is not news. */
    },
  })
  return {
    async query(text, params = []) {
      return await timed(text, () => sql.unsafe<Row[]>(text, [...params]))
    },
    async transaction(work, mode) {
      /* The driver's own type unwraps arrays of queries; `work` returns a plain value. */
      let result: { value: Awaited<ReturnType<typeof work>> } | undefined
      const asked = performance.now()
      /* Bound, so the request's context reaches the statements even when the driver queues the callback. */
      await sql.begin(
        mode === 'snapshot' ? snapshotMode : '',
        AsyncLocalStorage.bind(async (tx: postgres.TransactionSql) => {
          notePoolWait(performance.now() - asked)
          result = {
            value: await work({
              async query(text, params = []) {
                return await timed(text, () => tx.unsafe<Row[]>(text, [...params]))
              },
            }),
          }
        }),
      )
      if (result === undefined) throw new Error('The transaction ended without a result')
      return result.value
    },
  }
}

/** Marks a local database kept in a folder by PGlite: `pglite://./.data/pglite`. */
const localScheme = 'pglite://'

/**
 * Postgres inside this process, stored in a folder: local development without
 * a database server. Never the default: only a `DATABASE_URL` that names it
 * opens it. The package is a development dependency, found at run time in
 * `node_modules` and kept out of the server bundle, so its name is not a
 * literal the bundler can follow.
 */
function openLocal(folder: string): Database {
  const packageName = '@electric-sql/pglite'
  const opening = (import(/* @vite-ignore */ packageName) as Promise<typeof Pglite>).then(
    async ({ PGlite }) => {
      const { mkdir } = await import('node:fs/promises')
      await mkdir(folder, { recursive: true })
      return await PGlite.create(folder)
    },
  )
  /* A failure to open is met by every query, which awaits this again. */
  opening.catch(() => undefined)
  return {
    async query(text, params = []) {
      const local = await opening
      return await timed(text, async () => (await local.query<Row>(text, [...params])).rows)
    },
    async transaction(work, mode) {
      const local = await opening
      const asked = performance.now()
      /* One connection: a query made outside while this runs waits for it to end. */
      return await local.transaction(
        AsyncLocalStorage.bind(async (tx: Pglite.Transaction) => {
          notePoolWait(performance.now() - asked)
          /* PGlite begins with no options: in process, a statement costs no round trip. */
          if (mode === 'snapshot') await tx.query(`SET TRANSACTION ${snapshotMode}`)
          return await work({
            async query(text, params = []) {
              return await timed(text, async () => (await tx.query<Row>(text, [...params])).rows)
            },
          })
        }),
      )
    },
  }
}

/** The database named by `DATABASE_URL`. Throws `NotConfigured` without one. */
export function database(): Database {
  if (opened) return opened
  const url = process.env.DATABASE_URL
  if (url === undefined || url === '') throw new NotConfigured('DATABASE_URL')
  opened = url.startsWith(localScheme) ? openLocal(url.slice(localScheme.length)) : open(url)
  return opened
}

/** A column read as text. */
export function text(record: Row, column: string): string {
  const value = record[column]
  if (typeof value !== 'string') throw new Error(`Column ${column} is not text`)
  return value
}

/** A column read as text, or `null`. */
export function textOrNull(record: Row, column: string): string | null {
  const value = record[column]
  return value === null || value === undefined ? null : text(record, column)
}

/** A whole number column. The driver hands a `bigint` over as text. */
export function whole(record: Row, column: string): number {
  const value = Number(record[column])
  if (!Number.isSafeInteger(value)) throw new Error(`Column ${column} is not a whole number`)
  return value
}
