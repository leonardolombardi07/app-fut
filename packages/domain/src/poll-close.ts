import { type Poll } from './community'
import { Instant } from './ids'
import { sessionEndOf, type Session } from './session'

/** How long a finished day's polls stay open (the owner, 2026-12-11). */
export const pollOpenHours = 48

type DayTimes = Pick<Session, 'startsAt' | 'durationMinutes'>
type Day = Pick<Session, 'status' | 'startsAt' | 'durationMinutes'>

function hoursAfter(instant: string, hours: number): Instant {
  return Instant.parse(new Date(Date.parse(instant) + hours * 3_600_000).toISOString())
}

/** When a day ends: its start and duration, or its start when no duration is said. */
function dayEndOf(session: DayTimes): Instant {
  return sessionEndOf(session) ?? session.startsAt
}

/**
 * The deadline a poll gets when it opens, the day being finished at `openedAt`:
 * 48 hours after the later of the day's end and that moment, so a day finished
 * days late still gets its 48 hours of votes (the owner, 2026-12-11). Stored on
 * the poll as `closesAt`.
 */
export function pollClosesAtOnOpen(session: DayTimes, openedAt: Instant): Instant {
  const end = dayEndOf(session)
  return hoursAfter(Date.parse(openedAt) > Date.parse(end) ? openedAt : end, pollOpenHours)
}

/**
 * When a poll closes by itself: its stored `closesAt`, else 48 hours after
 * its day ends (a poll opened before the deadline was stored). Derived from
 * the day, it moves with the day's times while the poll is open; a closed
 * poll stays closed.
 */
export function pollClosesAt(poll: Pick<Poll, 'closesAt'> | undefined, session: DayTimes): Instant {
  return poll?.closesAt ?? hoursAfter(dayEndOf(session), pollOpenHours)
}

/**
 * Whether a poll of this day is due to close: the day finished and the
 * poll's deadline reached. The server writes the close (`closeDuePolls` in
 * `@repo/mocks`), so the history moves and the answers counted from it change.
 * `poll` absent: the day's poll not created yet, judged by the day alone.
 */
export function pollOverdue(
  poll: Pick<Poll, 'closesAt'> | undefined,
  session: Day,
  at: Instant,
): boolean {
  return session.status === 'finished' && Date.parse(at) >= Date.parse(pollClosesAt(poll, session))
}

/** Whether a poll still takes votes at an instant: open, and not past its deadline. */
export function pollTakesVotes(
  poll: Pick<Poll, 'status' | 'closesAt'>,
  session: Day,
  at: Instant,
): boolean {
  return poll.status === 'open' && !pollOverdue(poll, session, at)
}
