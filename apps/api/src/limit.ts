import { createHash } from 'node:crypto'
import { callerAddress, isPageQuery } from './caller'
import { database } from './sql'

/*
 * How many requests a caller may make a minute, counted in Postgres
 * (`store_limits`) so every instance shares the count. Applied to `/api/mcp`
 * and to what reads or runs a command without writing on `/api/v1`: named
 * queries and dry runs (a dry run copies the store under the write lock).
 *
 * The named queries the web app asks while rendering a page (a link preview,
 * a share picture), vouched for with its secret (`isPageQuery`), count apart
 * and higher: a chat app's crawler fetches many pages from few addresses,
 * and over the anonymous budget would get the generic preview and no picture.
 */

/** Requests per minute: a signed-in person, else an address; pages rendered, per either. */
export const perMinute = { person: 120, anonymous: 30, page: 300 } as const

/**
 * Count this request against the caller's minute. Answers the seconds to
 * wait when the caller is over, else null. An address is kept only as a hash.
 */
export async function overLimit(request: Request, actor: string | null): Promise<number | null> {
  const who =
    actor ??
    `ip:${createHash('sha256').update(callerAddress(request)).digest('base64url').slice(0, 22)}`
  const page = isPageQuery(request)
  const caller = page ? `page:${who}` : who
  const limit = page ? perMinute.page : actor === null ? perMinute.anonymous : perMinute.person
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
