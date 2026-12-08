import { createHash } from 'node:crypto'
import { database } from './sql'

/*
 * How many requests a caller may make a minute, counted in Postgres
 * (`store_limits`) so every instance shares the count. Applied to `/api/mcp`
 * and to what reads or runs a command without writing on `/api/v1`: named
 * queries and dry runs (a dry run copies the store under the write lock).
 */

/** Requests per minute: a signed-in person, else an address. */
export const perMinute = { person: 120, anonymous: 30 } as const

/**
 * The caller's address as the host vouches for it. On Vercel, `x-real-ip`
 * is set by the platform and a client cannot forge it; the first entry of
 * `x-forwarded-for` can be forged wherever the host does not overwrite the
 * header, so it is never read. Elsewhere nothing is trusted and every
 * anonymous caller shares one count: a new host must say how it passes the
 * address on (docs/backend.md, "Crossings for package 8").
 */
export function addressOf(request: Request): string {
  const vercel = process.env.VERCEL
  if (vercel === '1') return request.headers.get('x-real-ip') ?? 'unknown'
  return 'unvouched'
}

/**
 * Count this request against the caller's minute. Answers the seconds to
 * wait when the caller is over, else null. An address is kept only as a hash.
 */
export async function overLimit(request: Request, actor: string | null): Promise<number | null> {
  const caller =
    actor ??
    `ip:${createHash('sha256').update(addressOf(request)).digest('base64url').slice(0, 22)}`
  const limit = actor === null ? perMinute.anonymous : perMinute.person
  const [record] = await database().query(
    `INSERT INTO store_limits (caller, window_start, count)
     VALUES ($1, date_trunc('minute', now()), 1)
     ON CONFLICT (caller, window_start) DO UPDATE SET count = store_limits.count + 1
     RETURNING count, 60 - extract(second FROM now())::integer AS left_seconds`,
    [caller],
  )
  const count = Number(record?.count ?? 0)
  if (count === 1 && Math.random() < 0.05) {
    await database().query(
      `DELETE FROM store_limits WHERE window_start < now() - interval '10 minutes'`,
    )
  }
  return count > limit ? Math.max(1, Number(record?.left_seconds ?? 60)) : null
}
