import { extraTimeOf, type Match, type MatchEvent, type MatchLength } from '@repo/domain'
import { Pause } from 'lucide-react'
import { FormattedMessage } from 'react-intl'
import { cn } from '@/lib/cn'
import { useMatchClock } from './match-clock'

/**
 * A match's clock in a small strip, as the scoreboard reads it: time left
 * when the match has a length, time played when it is free, extra time from
 * its own start, stopped time left out. Silent: the horn is the pitch's.
 * Stopped, it says so beside the digits.
 */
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
    </span>
  )
}
