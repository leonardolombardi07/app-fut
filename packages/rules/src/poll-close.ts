import {
  awardVoteClosesAt,
  pollClosesAt,
  type Competition,
  pollOverdue,
  type Group,
  type Instant,
  type Poll,
  type Session,
  type SessionId,
} from '@repo/domain'
import { type Db } from './db'
import { voicesOfGroupAt } from './organizers'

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
 * The group championships in `scope` whose awards' vote ran out of days and
 * has no close written yet (C30.6). A day's scope has none. A championship
 * of no group is in nobody's groups: its close stays read from its deadline
 * (`awardVote`).
 */
function dueVotes(db: Db, at: Instant, scope: PollScope): Competition[] {
  if (!('groups' in scope)) return []
  return db.rows('competitions').filter((competition) => {
    if (competition.groupId === undefined || !scope.groups.has(competition.groupId)) return false
    if (competition.voteClosedAt !== undefined) return false
    const closesAt = awardVoteClosesAt(competition)
    return closesAt !== undefined && Date.parse(closesAt) <= Date.parse(at)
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
 *
 * A group championship's awards' vote past its days is closed with them
 * (C30.6): `voteClosedAt` written at the deadline itself, not at `at`, so it
 * is counted with the organizers its group had then, as it was read before
 * the close was written (`competitionVoices`).
 */
export function closeDuePolls(db: Db, at: Instant, scope: PollScope, voiceCount: boolean): number {
  const due = duePolls(db, at, scope)
  for (const poll of due) db.put('polls', closedAtDeadline(db, poll, voiceCount))
  const votes = dueVotes(db, at, scope)
  for (const competition of votes) {
    const closesAt = awardVoteClosesAt(competition)
    if (closesAt !== undefined) db.put('competitions', { ...competition, voteClosedAt: closesAt })
  }
  return due.length + votes.length
}

/**
 * A poll closed by its deadline: a ranked vote counted from then on with the
 * organizers its group had at the deadline, by the group's log (decision 68,
 * `voicesAt`), whenever the close is written. `voiceCount` shut (a build that
 * does not write row shape 14): the close alone.
 */
function closedAtDeadline(db: Db, poll: Poll, voiceCount: boolean): Poll {
  if (poll.kind !== 'bestPlayer' || !voiceCount) return { ...poll, status: 'closed' }
  const session = db.get('sessions', poll.sessionId)
  if (session === undefined) return { ...poll, status: 'closed' }
  return {
    ...poll,
    status: 'closed',
    voices: voicesOfGroupAt(db, session.groupId, pollClosesAt(poll, session)),
  }
}

/** Whether any poll or championship vote in `scope` is due to close: the check that costs no write. */
export function hasDuePolls(db: Db, at: Instant, scope: PollScope): boolean {
  return duePolls(db, at, scope).length > 0 || dueVotes(db, at, scope).length > 0
}

/** The championships whose vote `closeDuePolls` would close, by id, written nowhere. */
export function dueVoteIds(db: Db, at: Instant, scope: PollScope): string[] {
  return dueVotes(db, at, scope).map((competition) => competition.id)
}

/** The polls due to close in `scope`, by id: what `closeDuePolls` would close, written nowhere. */
export function duePollIds(db: Db, at: Instant, scope: PollScope): string[] {
  return duePolls(db, at, scope).map((poll) => poll.id)
}

/**
 * What the API's scoped close reads for `groups` (`polls.ts`, in SQL): the
 * open polls of those groups' days, those days, and those groups (their log
 * of organizers counts a ranked vote, decision 68). `closeDuePolls` over
 * these alone closes what it closes over the whole store, and writes the
 * same rows, which the money and trust suite checks for every persona. With
 * them, those groups' finished championships with no close written: their
 * awards' vote may be past its days (C30.6).
 */
export function closeReads(
  db: Db,
  groups: ReadonlySet<string>,
): { polls: Poll[]; sessions: Session[]; groups: Group[]; competitions: Competition[] } {
  const days = new Map(
    db
      .rows('sessions')
      .filter((session) => groups.has(session.groupId))
      .map((session) => [session.id, session]),
  )
  const polls = db
    .rows('polls')
    .filter((poll) => poll.status === 'open' && days.has(poll.sessionId))
  const sessions = [...new Set(polls.map((poll) => poll.sessionId))].flatMap((id) => {
    const day = days.get(id)
    return day === undefined ? [] : [day]
  })
  const theirs = [...new Set(sessions.map((session) => session.groupId))].flatMap((id) => {
    const group = db.get('groups', id)
    return group === undefined ? [] : [group]
  })
  const competitions = db
    .rows('competitions')
    .filter(
      (competition) =>
        competition.groupId !== undefined &&
        groups.has(competition.groupId) &&
        competition.status === 'finished' &&
        competition.voteClosedAt === undefined,
    )
  return { polls, sessions, groups: theirs, competitions }
}
