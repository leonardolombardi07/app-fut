import { pollOverdue, type Instant, type Poll, type SessionId } from '@repo/domain'
import { type Db } from './db'

/**
 * Whose polls a close may touch: one day's (`finishSession`), or the groups
 * of the reader whose request runs it (`readerOf(...).groups`), never a group
 * that reader may not see.
 */
export type PollScope = { sessionId: SessionId } | { groups: ReadonlySet<string> }

function duePolls(db: Db, at: Instant, scope: PollScope): Poll[] {
  return db.rows('polls').filter((poll) => {
    if (poll.status !== 'open') return false
    if ('sessionId' in scope && poll.sessionId !== scope.sessionId) return false
    const session = db.get('sessions', poll.sessionId)
    if (session === undefined) return false
    if ('groups' in scope && !scope.groups.has(session.groupId)) return false
    return pollOverdue(poll, session, at)
  })
}

/**
 * Close the open polls whose day finished past its deadline (`pollOverdue`:
 * the poll's `closesAt`, else 48 hours after the day ends), within `scope`: the close is a written fact,
 * so the day's history moves and the answers counted from it (the best of the
 * day, crowns, career) change, and a device holding an answer learns of it.
 * The mock and the API run this same code: the mock on each request
 * (`createHttpHandlers`), the API on a request at most once a minute per
 * reader (`polls.ts`), each for the reader's own groups; and `finishSession`
 * for a day finished late. Idempotent: a poll already closed is left as it
 * is, so a second run, or a second request racing the first under the write
 * lock, writes nothing. Returns how many it closed.
 */
export function closeDuePolls(db: Db, at: Instant, scope: PollScope): number {
  const due = duePolls(db, at, scope)
  for (const poll of due) db.put('polls', { ...poll, status: 'closed' })
  return due.length
}

/** Whether any poll in `scope` is due to close: the check that costs no write. */
export function hasDuePolls(db: Db, at: Instant, scope: PollScope): boolean {
  return duePolls(db, at, scope).length > 0
}
