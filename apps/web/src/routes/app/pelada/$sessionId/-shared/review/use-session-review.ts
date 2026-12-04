import { loggingReview, type LoggingReview, type Roster, type Session } from '@repo/domain'
import { useMemo } from 'react'
import { type SessionPlay } from '../use-session-play'

/**
 * The logging review of one pelada: its ended matches, its day total and
 * who confirmed. A live match is still being logged, so it waits until it ends.
 */
export function useSessionReview(session: Session, play: SessionPlay, roster: Roster): LoggingReview {
  return useMemo(
    () =>
      loggingReview({
        matches: play.matches.filter((match) => match.status === 'finished'),
        eventsByMatch: play.eventsByMatch,
        tally: play.tally,
        confirmed: roster.confirmed,
        over: session.status === 'finished',
      }),
    [play.matches, play.eventsByMatch, play.tally, roster.confirmed, session.status],
  )
}
