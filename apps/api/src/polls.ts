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
 * instance looks at most once a minute per reader for an open poll past its
 * deadline in that reader's own groups, and writes the closes as one operator
 * write when it finds one (`closeDuePolls`, the mock's own code, under the
 * write lock). A request never closes a poll of a group its reader may not
 * see. A poll no reader of its group reaches stays open in the store; votes on
 * it are refused all the same (`pollTakesVotes`), and the next request of one
 * of its group closes it.
 *
 * The look is one statement on the typed tables, never the instance's whole
 * cache: a request that reads by subject alone would otherwise wait for the
 * cache to load on a cold instance (about 90 ms on the seed, measured
 * 2026-12-11, and growing with the store). The rule stays one: the statement
 * fetches the open polls' stored deadlines and their finished days' times,
 * `pollOverdue` judges them. The rows engine has no such tables and is looked at through
 * its store.
 */

const everyMs = 60_000
/** When each reader last looked, on this instance; cleared whole when it grows past a bound. */
const lookedAt = new Map<string, number>()

/**
 * Close the polls past their deadline in the reader's own groups, at most
 * once a minute per reader here. Never for nobody signed in, never in a group
 * the reader may not see (`readerOf`, under the write lock), and never fails
 * the request. Idempotent and safe when requests race: the write lock orders
 * the closes and the second finds the polls closed, writing nothing.
 */
export async function closeDuePollsSoon(actor: string | null): Promise<void> {
  if (actor === null) return
  const now = Date.now()
  if (now - (lookedAt.get(actor) ?? Number.NEGATIVE_INFINITY) < everyMs) return
  if (lookedAt.size >= 10_000) lookedAt.clear()
  lookedAt.set(actor, now)
  const at = Instant.parse(new Date(now).toISOString())
  try {
    if (!(await anyDue(actor, at))) return
    const { closeDuePolls, readerOf } = await import('@repo/mocks')
    await operate((db) =>
      closeDuePolls(db, at, { groups: readerOf(db, actor).groups }) > 0 ? ['polls'] : [],
    )
  } catch (error) {
    /* A store that cannot be written now (read-only, importing, behind): the next minute tries again, and the request goes on. */
    writeLine({
      level: 'warn',
      message: 'Closing the polls past their deadline failed',
      error: describeError(error),
    })
  }
}

/**
 * Whether an open poll's day in one of the reader's groups finished past its
 * deadline: one statement, the engine's with it. Its groups are those any
 * Player or membership of the reader names (as `readerFrom` in `subjects.ts`
 * starts from), a bound from above: the write itself keeps to `readerOf`.
 */
async function anyDue(actor: string, at: Instant): Promise<boolean> {
  const found: Row[] = await database().query(
    `WITH mine AS (
       SELECT key, body FROM players WHERE NOT gone AND ((body #>> '{personId}') = $1 OR key = $1)),
     selves AS (SELECT $1 AS id UNION SELECT key FROM mine),
     theirs AS (
       SELECT body #>> '{groupId}' AS g FROM mine
       UNION SELECT group_id FROM memberships WHERE NOT gone AND player_id IN (SELECT id FROM selves))
     SELECT m.engine, s.body #>> '{startsAt}' AS starts_at, s.body #>> '{durationMinutes}' AS minutes,
       p.body #>> '{closesAt}' AS closes_at
     FROM store_meta m
     LEFT JOIN (polls p JOIN sessions s ON s.key = p.session_id
       AND NOT s.gone AND (s.body #>> '{status}') = 'finished'
       AND s.group_id IN (SELECT g FROM theirs WHERE g IS NOT NULL))
       ON NOT p.gone AND (p.body #>> '{status}') = 'open'
     WHERE m.id = 1`,
    [actor],
  )
  if (textOrNull(found[0] ?? {}, 'engine') !== 'typed') {
    const { hasDuePolls, readerOf } = await import('@repo/mocks')
    return (
      await read((_backend, db) => hasDuePolls(db, at, { groups: readerOf(db, actor).groups }))
    ).result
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
    const closesAt = Instant.safeParse(row.closes_at)
    return pollOverdue(closesAt.success ? { closesAt: closesAt.data } : undefined, day, at)
  })
}
