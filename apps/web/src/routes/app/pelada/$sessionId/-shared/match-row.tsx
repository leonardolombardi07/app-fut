import { outcomeOf, scoreOf, sideStart, type Match, type MatchEvent } from '@repo/domain'
import { Play } from 'lucide-react'
import { FormattedMessage } from 'react-intl'
import { KitBadge } from '@/components/ui/kit-badge'
import { cn } from '@/lib/cn'

type Side = NonNullable<ReturnType<typeof sideStart>>

/**
 * A match as a scoreboard card: both sides stacked, each with its own score,
 * the winner marked and the loser dimmed, and the status in a column of its
 * own. A live match has no loser yet, so nothing is dimmed.
 */
export function MatchRow({
  match,
  number,
  events,
}: {
  match: Match
  number: number
  events: readonly MatchEvent[]
}) {
  const home = sideStart(match, events, 'home')
  const away = sideStart(match, events, 'away')
  if (!home || !away) return null
  const score = scoreOf(match, events)
  const outcome = match.status === 'finished' ? outcomeOf(score) : undefined
  return (
    <span className="flex min-h-20 w-full items-center gap-3 py-3">
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        <SideLine side={home} goals={score.home} result={resultOf(outcome, 'home')} />
        <SideLine side={away} goals={score.away} result={resultOf(outcome, 'away')} />
      </span>
      <span className="flex w-20 shrink-0 flex-col items-center justify-center gap-0.5 self-stretch border-l border-border pl-3 text-center text-sm">
        <Status status={match.status} />
        <span className="text-xs text-text-muted">
          <FormattedMessage id="match.title" values={{ number }} />
        </span>
      </span>
    </span>
  )
}

type Result = 'won' | 'lost' | 'open'

function resultOf(
  outcome: ReturnType<typeof outcomeOf> | undefined,
  side: 'home' | 'away',
): Result {
  if (outcome === undefined || outcome === 'draw') return 'open'
  return outcome === side ? 'won' : 'lost'
}

function SideLine({ side, goals, result }: { side: Side; goals: number; result: Result }) {
  return (
    <span
      className={cn(
        'flex min-w-0 items-center gap-2',
        result === 'lost' ? 'text-text-muted' : 'text-text',
      )}
    >
      <KitBadge kit={side.kit} colour={side.colour} name={side.name} size="sm" />
      <span className="min-w-0 flex-1 truncate font-semibold">{side.name}</span>
      <span className="w-6 shrink-0 text-right text-lg font-bold tabular-nums">{goals}</span>
      <span className="flex w-3 shrink-0 justify-center">
        {result === 'won' ? (
          <>
            <Play aria-hidden="true" className="size-2.5 rotate-180 fill-current" />
            <span className="sr-only">
              <FormattedMessage id="matches.won" />
            </span>
          </>
        ) : null}
      </span>
    </span>
  )
}

function Status({ status }: { status: Match['status'] }) {
  switch (status) {
    case 'live':
      return (
        <span className="font-semibold text-positive">
          <FormattedMessage id="matches.live" />
        </span>
      )
    case 'finished':
      return (
        <span className="font-semibold">
          <FormattedMessage id="matches.finished" />
        </span>
      )
    case 'scheduled':
      return (
        <span className="font-semibold text-text-muted">
          <FormattedMessage id="matches.scheduled" />
        </span>
      )
    case 'discarded':
      return (
        <span className="font-semibold text-text-muted">
          <FormattedMessage id="matches.discarded" />
        </span>
      )
  }
}
