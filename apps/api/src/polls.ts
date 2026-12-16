import { Instant, SessionMinutes, awardVoteClosesAt, pollOverdue } from '@repo/domain'
import { describeError, writeLine } from './context'
import { database, textOrNull, type Row } from './sql'
import { type Loaded } from './scoped-load'
import { openAreas, operate, read, scopedWrites, tellCommitted, type Written } from './store'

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
 * A group championship's awards' vote past its days is closed the same way
 * and in the same write (C30.6): `voteClosedAt` stamped at its deadline.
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
    await closeDue(actor, at, scopedWrites() ? 'scoped' : 'operate')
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
 * deadline: one statement, the engine's with it. Its groups are those the
 * reader's Players name (as `readerFrom` in `subjects.ts` starts from; from
 * P3b no membership row is read), a bound from above: the write itself keeps
 * to `readerOf`.
 */
async function anyDue(actor: string, at: Instant): Promise<boolean> {
  const found: Row[] = await database().query(
    `WITH mine AS (
       SELECT key, body FROM players WHERE NOT gone AND ((body #>> '{personId}') = $1 OR key = $1)),
     theirs AS (SELECT body #>> '{groupId}' AS g FROM mine)
     SELECT m.engine, s.body #>> '{startsAt}' AS starts_at, s.body #>> '{durationMinutes}' AS minutes,
       p.body #>> '{closesAt}' AS closes_at,
       (SELECT string_agg(c.body #>> '{finishedAt}', ' ') FROM competitions c
         WHERE NOT c.gone AND (c.body #>> '{status}') = 'finished'
           AND (c.body #>> '{voteClosedAt}') IS NULL AND (c.body #>> '{finishedAt}') IS NOT NULL
           AND c.group_id IN (SELECT g FROM theirs WHERE g IS NOT NULL)) AS vote_ends
     FROM store_meta m
     LEFT JOIN (polls p JOIN sessions s ON s.key = p.session_id
       AND NOT s.gone AND (s.body #>> '{status}') = 'finished'
       AND s.group_id IN (SELECT g FROM theirs WHERE g IS NOT NULL))
       ON NOT p.gone AND (p.body #>> '{status}') = 'open'
     WHERE m.id = 1`,
    [actor],
  )
  if (textOrNull(found[0] ?? {}, 'engine') !== 'typed') {
    const { hasDuePolls, readerOf } = await import('@repo/rules')
    return (
      await read((_backend, db) => hasDuePolls(db, at, { groups: readerOf(db, actor).groups }))
    ).result
  }
  /*
   * A championship's awards' vote past its days (C30.6): the same rule,
   * `awardVoteClosesAt`. The ends come as one text, space-separated, so no
   * driver's way of returning an array can turn them into "none".
   */
  const ends = textOrNull(found[0] ?? {}, 'vote_ends')
  const voteDue = (ends === null ? [] : ends.split(' ')).some((value) => {
    const finishedAt = Instant.safeParse(value)
    if (!finishedAt.success) return false
    const closesAt = awardVoteClosesAt({ status: 'finished', finishedAt: finishedAt.data })
    return closesAt !== undefined && Date.parse(closesAt) <= Date.parse(at)
  })
  if (voteDue) return true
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

/**
 * How the closes are written: as an operator write over the whole store,
 * under the global write lock ('operate'), or as a scoped write ('scoped',
 * step 9c of w25-handlers-move.md): the open polls of the reader's groups
 * and their days read in SQL under those groups' locks, closed by the same
 * code, stored as any scoped write is. The rows engine always operates.
 */
export type CloseWay = 'operate' | 'scoped'

/** Close the polls due in the reader's groups; how many were closed. */
export async function closeDue(
  actor: string,
  at: Instant,
  way: CloseWay = 'operate',
): Promise<number> {
  if (way === 'scoped') {
    const { NotTyped } = await import('./subjects')
    const { EngineSwitched } = await import('./typed-store')
    try {
      return await closeScoped(actor, at)
    } catch (error) {
      /* The rows engine serves: `checkMeta` says so, and the close operates instead. */
      if (!(error instanceof NotTyped) && !(error instanceof EngineSwitched)) throw error
    }
  }
  const { closeDuePolls, readerOf } = await import('@repo/rules')
  let closed = 0
  await operate((db) => {
    closed = closeDuePolls(db, at, { groups: readerOf(db, actor).groups }, openAreas().voiceCount)
    return closed > 0 ? ['polls', 'competitions'] : []
  })
  return closed
}

/*
 * What a scoped close reads (`closeReads` in @repo/rules says the same over a
 * whole store): the open polls of the groups' days, and those days. Every
 * row `closeDuePolls` reads for the groups, removed ones kept for their
 * versions.
 */
const openPolls = `(body #>> '{status}') = 'open'
  AND session_id IN (SELECT key FROM sessions WHERE group_id = ANY($1::text[]))`
const theirDays = `group_id = ANY($1::text[])
  AND key IN (SELECT session_id FROM polls WHERE NOT gone AND (body #>> '{status}') = 'open')`
/* The groups themselves: their log of organizers counts a ranked vote (decision 68). */
const theirGroups = `key = ANY($1::text[])`
/* Their finished championships with no close written: an awards' vote may be past its days (C30.6). */
const theirVotes = `group_id = ANY($1::text[]) AND (body #>> '{status}') = 'finished'
  AND (body #>> '{voteClosedAt}') IS NULL`

async function closeScoped(actor: string, at: Instant): Promise<number> {
  const { closeDuePolls } = await import('@repo/rules')
  const { listenerIn } = await import('./subjects')
  const { load } = await import('./scoped-load')
  const { checkMeta } = await import('./scoped-runner')
  const typed = await import('./typed-store')
  for (let attempt = 1; ; attempt += 1) {
    const written: Omit<Written, 'response'> = {
      seq: 0,
      rows: 0,
      skipped: false,
      made: 0,
      repeated: false,
      effect: undefined,
      head: 0,
      wrote: [],
      signals: [],
    }
    try {
      const closed = await database().transaction(async (tx) => {
        /* The head as the scoped runner checks it: the typed engine, caught up, a shape this build reads, no import. */
        const [meta] = await tx.query(
          'SELECT seq, epoch, shape, importing, engine, typed_seq FROM store_meta WHERE id = 1',
        )
        if (!meta) throw new Error('The store was not set up')
        checkMeta(meta)
        /* Read again under the locks: whose groups, and their open polls. */
        const groups = [...(await listenerIn(tx, actor)).groups].sort()
        if (groups.length === 0) return 0
        const held = groups.map((group) => `g:${group}`)
        await typed.takeLocks(tx, false, held)
        const loaded: Loaded = new Map()
        await load(
          tx,
          loaded,
          (resource) =>
            resource === 'polls'
              ? openPolls
              : resource === 'sessions'
                ? theirDays
                : resource === 'groups'
                  ? theirGroups
                  : resource === 'competitions'
                    ? theirVotes
                    : null,
          [typed.pgArray(groups)],
        )
        const overlay = new typed.Overlay({
          entry: (resource, key) => loaded.get(resource)?.get(key),
          entries: (resource) => loaded.get(resource) ?? [],
          processed: () => false,
        })
        const count = closeDuePolls(
          overlay.db(),
          at,
          { groups: new Set(groups) },
          openAreas().voiceCount,
        )
        if (count === 0) return 0
        const plan = typed.changesOf(overlay)
        const outside = plan.scopes.filter((scope) => !held.includes(scope))
        if (outside.length > 0) throw new typed.Again('scope', outside)
        await typed.storePlan(
          tx,
          null,
          {},
          { plan, changed: new Set(['polls', 'competitions']), minted: [], at: new Date(at) },
          written,
          () => undefined,
        )
        return count
      })
      if (written.signals.length > 0) await tellCommitted(written.signals, null)
      return closed
    } catch (error) {
      if (attempt >= typed.maxAttempts || !(error instanceof typed.Again)) throw error
    }
  }
}
