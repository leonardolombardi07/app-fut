import {
  currentTallies,
  loggingReview,
  sessionBlockMinutes,
  type Attendance,
  type LoggingReview,
  type Match,
  type MatchEvent,
  type MatchId,
  type Roster,
  type Session,
  type SessionTally,
} from '@repo/domain'
import { useMemo } from 'react'
import {
  daySubject,
  groupEventsByMatch,
  useMatches,
  useMatchEvents,
  useNow,
  useRoster,
  useTallies,
} from '@/lib/data'
import { type SessionPlay } from '../use-session-play'

/**
 * Whether the day is there to be reviewed: it began, or it is past its usual
 * length with nobody opening it (the day nothing was logged). Before that a
 * group that logs afterwards would see a red 0 at kick-off.
 */
export function useReviewable(session: Session): { reviewable: boolean; over: boolean } {
  const at = useNow()
  const past =
    session.status === 'scheduled' &&
    Date.parse(session.startsAt) + (session.durationMinutes ?? sessionBlockMinutes) * 60_000 <
      Date.parse(at)
  return {
    reviewable: session.status === 'live' || session.status === 'finished' || past,
    over: session.status === 'finished' || past,
  }
}

function useReviewOf(
  session: Session,
  matches: readonly Match[],
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>,
  tally: SessionTally | undefined,
  confirmed: readonly Attendance[],
  ending: boolean,
): LoggingReview {
  const reviewable = useReviewable(session)
  const over = ending || reviewable.over
  return useMemo(
    () =>
      loggingReview({
        /* A live match is still being logged: it waits until it ends. */
        matches: matches.filter((match) => match.status === 'finished'),
        eventsByMatch,
        tally,
        confirmed,
        over,
      }),
    [matches, eventsByMatch, tally, confirmed, over],
  )
}

/** `ending`: the organizer is closing the day, so it is judged as over before it is. */
export function useSessionReview(
  session: Session,
  play: SessionPlay,
  roster: Roster,
  ending = false,
): LoggingReview {
  return useReviewOf(
    session,
    play.matches,
    play.eventsByMatch,
    play.tally,
    roster.confirmed,
    ending,
  )
}

/** For the header's icon: none of the day's numbers, table or leaders are computed for it. */
export function useHeaderReview(session: Session): LoggingReview {
  const day = useMemo(() => [daySubject(session.id)], [session.id])
  const all = useMatches(day)
  const matches = useMemo(
    () =>
      all.filter(
        (match) =>
          match.context.kind === 'session' &&
          match.context.sessionId === session.id &&
          match.status === 'finished',
      ),
    [all, session.id],
  )
  const ids = useMemo(() => matches.map((match) => match.id), [matches])
  const events = useMatchEvents(day, ids)
  const eventsByMatch = useMemo(() => groupEventsByMatch(events), [events])
  const sessionIds = useMemo(() => [session.id], [session.id])
  const tallies = useTallies(sessionIds)
  const tally = useMemo(() => currentTallies(tallies).get(session.id), [tallies, session.id])
  const roster = useRoster(session.id, session.capacity)
  return useReviewOf(session, matches, eventsByMatch, tally, roster.confirmed, false)
}
