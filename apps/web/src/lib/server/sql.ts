import postgres from 'postgres'

/*
 * The one connection to Postgres. Server only: reached through a dynamic
 * import from a route's server handler, never from code the browser loads.
 *
 * Every statement is plain text with numbered parameters, cast in the SQL
 * itself, so nothing depends on how the driver guesses a parameter's type.
 */

/** A value sent as a statement's parameter. */
export type Param = string | number | boolean | null

/** One answer row, columns by name. */
export type Record = { [column: string]: unknown }

/** Runs statements, either on its own or inside a transaction. */
export type Queryable = {
  query: (text: string, params?: readonly Param[]) => Promise<Record[]>
}

export type Database = Queryable & {
  /** Everything `work` runs commits together, or not at all when it throws. */
  transaction: <Result>(work: (tx: Queryable) => Promise<Result>) => Promise<Result>
}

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
    /* A serverless instance answers one request at a time; two leaves room for a read beside a write. */
    max: 2,
    idle_timeout: 20,
    connect_timeout: 10,
    onnotice() {
      /* "relation already exists, skipping" from the setup is not news. */
    },
  })
  return {
    async query(text, params = []) {
      return await sql.unsafe<Record[]>(text, [...params])
    },
    async transaction(work) {
      /* The driver's own type unwraps arrays of queries; `work` returns a plain value. */
      let result: { value: Awaited<ReturnType<typeof work>> } | undefined
      await sql.begin(async (tx) => {
        result = {
          value: await work({
            async query(text, params = []) {
              return await tx.unsafe<Record[]>(text, [...params])
            },
          }),
        }
      })
      if (result === undefined) throw new Error('The transaction ended without a result')
      return result.value
    },
  }
}

/** The database named by `DATABASE_URL`. Throws `NotConfigured` without one. */
export function database(): Database {
  if (opened) return opened
  const url = process.env.DATABASE_URL
  if (url === undefined || url === '') throw new NotConfigured('DATABASE_URL')
  opened = open(url)
  return opened
}

/** A column read as text. */
export function text(record: Record, column: string): string {
  const value = record[column]
  if (typeof value !== 'string') throw new Error(`Column ${column} is not text`)
  return value
}

/** A column read as text, or `null`. */
export function textOrNull(record: Record, column: string): string | null {
  const value = record[column]
  return value === null || value === undefined ? null : text(record, column)
}

/** A whole number column. The driver hands a `bigint` over as text. */
export function whole(record: Record, column: string): number {
  const value = Number(record[column])
  if (!Number.isSafeInteger(value)) throw new Error(`Column ${column} is not a whole number`)
  return value
}
