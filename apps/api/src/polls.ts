import { Instant } from '@repo/domain'
import { describeError, writeLine } from './context'
import { operate, read } from './store'

/*
 * A day's polls close by themselves 48 hours after the day ends (C25.15,
 * `pollClosesAt`). The close must be written, not only derived: only a write
 * moves the day's history, so the answers counted from it (`groupStats`,
 * careers, `groupFacts`' best of the day) change and a device holding one
 * learns it. Nothing here runs on a schedule: Vercel runs no worker
 * (docs/backend.md, "Where the API runs"), and a GitHub schedule is late,
 * dropped at busy hours and spends the Actions minutes the releases need
 * (docs/operations.md). So the request path writes it: before answering, an
 * instance looks at most once a minute for an open poll past its deadline, in
 * its cache (no query when its cache is current), and writes the closes as one
 * operator write when it finds one. A poll nobody's request reaches stays open
 * in the store; votes on it are refused all the same (`pollTakesVotes`), and
 * the next request of anyone closes it.
 */

const everyMs = 60_000
let lookedAt = Number.NEGATIVE_INFINITY

/** Close the polls past their deadline, at most once a minute here. Never fails the request. */
export async function closeDuePollsSoon(): Promise<void> {
  const now = Date.now()
  if (now - lookedAt < everyMs) return
  lookedAt = now
  const at = Instant.parse(new Date(now).toISOString())
  try {
    const { closeDuePolls, hasDuePolls } = await import('@repo/mocks')
    const { result: due } = await read((_backend, db) => hasDuePolls(db, at))
    if (!due) return
    await operate((db) => (closeDuePolls(db, at) > 0 ? ['polls'] : []))
  } catch (error) {
    /* A store that cannot be written now (read-only, importing, behind): the next minute tries again, and the request goes on. */
    writeLine({
      level: 'warn',
      message: 'Closing the polls past their deadline failed',
      error: describeError(error),
    })
  }
}
