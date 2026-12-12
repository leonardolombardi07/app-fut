import { Instant, SessionMinutes, pollOverdue } from '@repo/domain'
import { describeError, writeLine } from './context'
import { database, textOrNull, type Row } from './sql'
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
 * instance looks at most once a minute for an open poll past its deadline and
 * writes the closes as one operator write when it finds one (`closeDuePolls`,
 * the mock's own code, under the write lock). A poll nobody's request reaches
 * stays open in the store; votes on it are refused all the same
 * (`pollTakesVotes`), and the next request of anyone closes it.
 *
 * The look is one statement on the typed tables, never the instance's whole
 * cache: a request that reads by subject alone would otherwise wait for the
 * cache to load on a cold instance (about 90 ms on the seed, measured
 * 2026-12-11, and growing with the store). The rule stays one: the statement
 * fetches the times of the finished days with an open poll, `pollOverdue`
 * judges them. The rows engine has no such tables and is looked at through
 * its store.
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
    if (!(await anyDue(at))) return
    const { closeDuePolls } = await import('@repo/mocks')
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

/** Whether an open poll's day finished past its deadline: one statement, the engine's with it. */
async function anyDue(at: Instant): Promise<boolean> {
  const found: Row[] = await database().query(
    `SELECT m.engine, s.body #>> '{startsAt}' AS starts_at, s.body #>> '{durationMinutes}' AS minutes
     FROM store_meta m
     LEFT JOIN (polls p JOIN sessions s ON s.key = p.session_id
       AND NOT s.gone AND (s.body #>> '{status}') = 'finished')
       ON NOT p.gone AND (p.body #>> '{status}') = 'open'
     WHERE m.id = 1`,
  )
  if (textOrNull(found[0] ?? {}, 'engine') !== 'typed') {
    const { hasDuePolls } = await import('@repo/mocks')
    return (await read((_backend, db) => hasDuePolls(db, at))).result
  }
  return found.some((row) => {
    const startsAt = Instant.safeParse(row.starts_at)
    if (!startsAt.success) return false
    const minutes = SessionMinutes.safeParse(Number(row.minutes))
    const day = {
      status: 'finished' as const,
      startsAt: startsAt.data,
      ...(row.minutes === null || !minutes.success ? {} : { durationMinutes: minutes.data }),
    }
    return pollOverdue(day, at)
  })
}
