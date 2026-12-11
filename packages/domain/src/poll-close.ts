import { type Poll } from './community'
import { Instant } from './ids'
import { sessionEndOf, type Session } from './session'

/** How long a finished day's polls stay open after the day ends (the owner, 2026-12-11). */
export const pollOpenHours = 48

/**
 * When a day's polls close by themselves: 48 hours after the day ends, its
 * start and duration (a day with no duration said ends at its start). Derived,
 * not stored: the day says when it is (architecture.md section 18), so moving
 * an open day's times moves its polls' deadline, and a closed poll stays
 * closed. A day whose finish is tapped past this has its poll closed at once.
 */
export function pollClosesAt(session: Pick<Session, 'startsAt' | 'durationMinutes'>): Instant {
  const end = sessionEndOf(session) ?? session.startsAt
  return Instant.parse(new Date(Date.parse(end) + pollOpenHours * 3_600_000).toISOString())
}

/**
 * Whether a poll still takes votes at an instant: open, and its day not
 * finished past the deadline. A day not finished yet keeps its poll open.
 */
export function pollTakesVotes(
  poll: Pick<Poll, 'status'>,
  session: Pick<Session, 'status' | 'startsAt' | 'durationMinutes'>,
  at: Instant,
): boolean {
  return poll.status === 'open' && !pollOverdue(session, at)
}

/**
 * Whether an open poll of this day is due to close: the day finished and its
 * deadline reached. The server writes the close (`closeDuePolls` in
 * `@repo/mocks`), so the history moves and the answers counted from it change.
 */
export function pollOverdue(
  session: Pick<Session, 'status' | 'startsAt' | 'durationMinutes'>,
  at: Instant,
): boolean {
  return session.status === 'finished' && Date.parse(at) >= Date.parse(pollClosesAt(session))
}
