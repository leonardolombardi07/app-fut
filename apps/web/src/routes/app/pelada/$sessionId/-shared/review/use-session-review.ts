import { loggingReview, type LoggingReview, type Roster, type Session } from '@repo/domain'
import { useMemo } from 'react'
import { useNow } from '@/lib/data'
import { type SessionPlay } from '../use-session-play'

/**
 * Whether the day is there to be reviewed: it began, or its time has come
 * and gone with nobody opening it (the day nothing was logged).
 */
export function useReviewable(session: Session): { reviewable: boolean; over: boolean } {
  const at = useNow()
  const past = session.status === 'scheduled' && session.startsAt < at
  return {
    reviewable: session.status === 'live' || session.status === 'finished' || past,
    over: session.status === 'finished' || past,
  }
}

/**
 * The logging review of one pelada: its ended matches, its day total and
 * who confirmed. A live match is still being logged, so it waits until it ends.
 */
export function useSessionReview(
  session: Session,
  play: SessionPlay,
  roster: Roster,
): LoggingReview {
  const { over } = useReviewable(session)
  return useMemo(
    () =>
      loggingReview({
        matches: play.matches.filter((match) => match.status === 'finished'),
        eventsByMatch: play.eventsByMatch,
        tally: play.tally,
        confirmed: roster.confirmed,
        over,
      }),
    [play.matches, play.eventsByMatch, play.tally, roster.confirmed, over],
  )
}
