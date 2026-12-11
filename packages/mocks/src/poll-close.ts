import { pollOverdue, type Instant, type SessionId } from '@repo/domain'
import { type Db } from './db'

/**
 * Close the open polls whose day finished past its deadline (`pollOverdue`,
 * 48 hours after the day ends), every one or only one day's: the close is a
 * written fact, so the day's history moves and the answers counted from it
 * (the best of the day, crowns, career) change, and a device holding an
 * answer learns of it. The mock and the API run this same code: the mock on
 * each request (`createHttpHandlers`), the API on a request at most once a
 * minute per instance (`polls.ts`), and `finishSession` for a day finished
 * late. Returns how many it closed; closing one already closed writes nothing.
 */
export function closeDuePolls(db: Db, at: Instant, only?: SessionId): number {
  let closed = 0
  for (const poll of db.rows('polls')) {
    if (poll.status !== 'open' || (only !== undefined && poll.sessionId !== only)) continue
    const session = db.get('sessions', poll.sessionId)
    if (session === undefined || !pollOverdue(session, at)) continue
    db.put('polls', { ...poll, status: 'closed' })
    closed += 1
  }
  return closed
}

/** Whether any open poll is due to close: the check that costs no write. */
export function hasDuePolls(db: Db, at: Instant): boolean {
  return db.rows('polls').some((poll) => {
    if (poll.status !== 'open') return false
    const session = db.get('sessions', poll.sessionId)
    return session !== undefined && pollOverdue(session, at)
  })
}
