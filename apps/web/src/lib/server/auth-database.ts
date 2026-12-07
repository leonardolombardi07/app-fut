import { drizzle } from 'drizzle-orm/pg-proxy'
import { database, type Param } from './sql'

/*
 * Drizzle for Better Auth's adapter, over the `Database` seam of `sql.ts`
 * instead of a connection of its own: the same two-connection pool, every
 * statement counted and timed into the request, and both drivers (`postgres`
 * and PGlite) without Drizzle importing either. Drizzle's proxy driver asks
 * for each row as an array in column order; the seam answers objects whose
 * keys are in that order, and the adapter never selects two columns of one
 * name (it joins nothing).
 *
 * The proxy has no transactions. The adapter needs none on Postgres: taking a
 * one-time secret is one `DELETE ... RETURNING`, a rate limit's step one
 * `UPDATE ... RETURNING`.
 */

function param(value: unknown): Param {
  if (value === null || value === undefined) return null
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value
  }
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'bigint') return value.toString()
  return JSON.stringify(value)
}

export function authDatabase() {
  return drizzle(async (text, params: unknown[]) => {
    const rows = await database().query(text, params.map(param))
    return { rows: rows.map((row) => Object.values(row)) }
  })
}
