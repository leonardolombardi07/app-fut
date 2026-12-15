import { deployment } from './build'
import { describeError, writeLine } from './context'
import { database } from './sql'

/*
 * Counts of how the API is used, a day at a time, kept for 35 days in
 * `store_limits` beside the rate limits (`u:day:<name>` rows; `limit.ts`
 * sweeps them later than its own). A count names a kind of request, never
 * who made it: no account, no address, no id. What it answers: whether
 * something is still asked for before it is taken away (the old whole
 * lists, docs/operations.md, "Before the old lists go"). Counting never
 * fails a request: a count that cannot be kept is logged and dropped.
 */

/** Days a usage count is kept; `limit.ts` sweeps them after this. */
export const usageKeptDays = 35

/** One more `name` today. */
export async function countUsage(name: string): Promise<void> {
  try {
    await database().query(
      `INSERT INTO store_limits (caller, window_start, count)
       VALUES ($1, date_trunc('day', now()), 1)
       ON CONFLICT (caller, window_start) DO UPDATE SET count = store_limits.count + 1`,
      [`u:day:${name}`],
    )
  } catch (error) {
    writeLine({ level: 'warn', event: 'usage.failed', name, error: describeError(error) })
  }
}

/** The day this instance last said it served, as `YYYY-MM-DD` in UTC. */
let servedOn: string | undefined

/**
 * Once a day per instance: this build answered requests today. Beside a
 * zero, it tells "nothing asked" from "the build that counts was not serving".
 */
export async function countServed(): Promise<void> {
  const today = new Date().toISOString().slice(0, 10)
  if (servedOn === today) return
  servedOn = today
  await countUsage(`served:${deployment().commit}`)
}
