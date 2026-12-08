import { extraTimeOf, type Match, type MatchEvent, type MatchLength } from '@repo/domain'
import { Pause } from 'lucide-react'
import { FormattedMessage } from 'react-intl'
import { cn } from '@/lib/cn'
import { dot } from '@/lib/punctuation'
import { useGoalLimit } from './goal-limit'
import { useMatchClock } from './match-clock'

/** As the scoreboard reads it. Silent: the horn is the pitch's. */
export function StripClock({
  match,
  events,
  length,
}: {
  match: Match
  events: readonly MatchEvent[]
  length: MatchLength
}) {
  const period = extraTimeOf(events)
  const clock = useMatchClock(
    period?.at ?? match.startedAt,
    period === undefined ? length : null,
    events,
    { silent: true },
  )
  const limit = useGoalLimit(match, events, { silent: true })
  const reached = period === undefined ? limit.reached : undefined
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 tabular-nums',
        clock.paused ? 'font-semibold text-text' : 'text-text-muted',
      )}
      data-testid="day-strip-clock"
      data-paused={clock.paused}
    >
      {clock.paused ? (
        <>
          <Pause aria-hidden="true" className="size-3.5" />
          <span className="sr-only @md:not-sr-only">
            <FormattedMessage id="play.paused" />
          </span>
        </>
      ) : null}
      {clock.label}
      {limit.target === undefined || period !== undefined ? null : (
        <span className={cn(reached !== undefined && 'font-semibold text-text')}>
          {dot}
          {reached === undefined ? (
            <FormattedMessage id="play.goalLimit" values={{ goals: limit.target }} />
          ) : (
            <FormattedMessage id="play.goalLimit.reached.short" values={{ goals: limit.target }} />
          )}
        </span>
      )}
    </span>
  )
}
