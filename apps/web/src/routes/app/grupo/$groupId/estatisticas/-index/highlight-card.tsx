import { type SessionId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { CalendarDays, ListOrdered } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { StageCard } from '@/components/ui/card'
import { cn } from '@/lib/cn'
import { dot } from '@/lib/punctuation'
import { PosterShare } from './poster-share'

/** What one card says: who, how much, and the line that explains it. */
export type CardFact = {
  id: string
  title: string
  /** The title away from the screen, where "seu" would be nobody's: defaults to `title`. */
  shareTitle?: string
  names: readonly string[]
  value: string
  /** True of everyone the card names, or empty. */
  detail: string
  /** Others with exactly the same numbers. */
  tied: number
  /** The day it happened on, when it is one game or one night: the card leads there. */
  sessionId?: SessionId
}

/** Where a card is from, for what leaves the app. */
export type CardOrigin = { groupName: string; periodLabel: string; url: string }

/** One card worth posting: the title in teletext, the names in stencil, the number in volt. */
export function HighlightCard({
  fact,
  index,
  origin,
  onOpenRanking,
}: {
  fact: CardFact
  /** Its place in the grid: neighbours tilt opposite ways. */
  index: number
  origin: CardOrigin
  /** When the card is the top of a ranking with more to show. */
  onOpenRanking?: () => void
}) {
  const intl = useIntl()
  const names = intl.formatList(fact.names, { type: 'conjunction' })
  const title = fact.shareTitle ?? fact.title
  const tied =
    fact.tied > 0 ? intl.formatMessage({ id: 'stats.highlight.tied' }, { count: fact.tied }) : ''
  const detail = [fact.detail, tied].filter((part) => part !== '').join(dot)
  const shareText = intl.formatMessage(
    { id: 'stats.highlight.shareText' },
    {
      title,
      names,
      value: fact.value,
      detail,
      group: origin.groupName,
      period: origin.periodLabel,
    },
  )
  return (
    <li className="flex">
      <StageCard
        /* A slight, alternating tilt where there is room; straight on a phone. */
        className={cn(
          'flex w-full flex-col gap-3',
          index % 2 === 0 ? '@xl:-rotate-1' : '@xl:rotate-1',
        )}
        data-testid={`highlight-${fact.id}`}
      >
        <p className="font-teletext text-lg leading-none tracking-widest text-volt uppercase">
          {fact.title}
        </p>
        {/* Three names or more need the width: the number goes under them. */}
        <div
          className={cn(
            'flex gap-3',
            fact.names.length >= 3 ? 'flex-col items-start' : 'items-end justify-between',
          )}
        >
          <h3 className="min-w-0 font-stencil text-3xl leading-none break-words uppercase">
            {names}
          </h3>
          <p className="shrink-0 font-stencil text-5xl leading-none text-volt tabular-nums">
            {fact.value}
          </p>
        </div>
        <p className="text-sm text-on-stage-muted empty:hidden">{detail}</p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-stage-line pt-3">
          {onOpenRanking ? (
            <button
              type="button"
              data-testid={`highlight-${fact.id}-ranking`}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-stage-line px-4 text-sm font-semibold text-on-stage hover:border-volt"
              onClick={onOpenRanking}
            >
              <ListOrdered aria-hidden="true" className="size-4" />
              <FormattedMessage id="stats.highlight.ranking" />
            </button>
          ) : fact.sessionId === undefined ? (
            <span className="truncate font-teletext text-base tracking-wider text-on-stage-muted uppercase">
              {origin.periodLabel}
            </span>
          ) : (
            <Link
              to="/app/pelada/$sessionId"
              params={{ sessionId: fact.sessionId }}
              data-testid={`highlight-${fact.id}-day`}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-stage-line px-4 text-sm font-semibold text-on-stage hover:border-volt"
            >
              <CalendarDays aria-hidden="true" className="size-4" />
              <FormattedMessage id="stats.historic.open" />
            </Link>
          )}
          <PosterShare
            testId={`highlight-${fact.id}-share`}
            fileName={fact.id}
            text={shareText}
            url={origin.url}
            poster={() => ({
              kind: 'award',
              group: origin.groupName,
              period: origin.periodLabel,
              app: intl.formatMessage({ id: 'app.name' }),
              title,
              names,
              value: fact.value,
              detail,
            })}
          />
        </div>
      </StageCard>
    </li>
  )
}
