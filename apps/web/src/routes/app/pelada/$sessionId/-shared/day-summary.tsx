import {
  dayStats,
  rankDay,
  type DayLeaders,
  type DayPlayerRow,
  type DayStat,
  type DaySummary,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { useId, useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/cn'
import { dot } from '@/lib/punctuation'
import { nameOf, type Squad } from '../../../-shared/use-squad'

const shownRows = 5

const captionOf: Record<DayStat, MessageKey> = {
  goals: 'day.stat.goals',
  assists: 'day.stat.assists',
  wins: 'day.stat.wins',
  cards: 'day.stat.cards',
}

/**
 * The day in numbers, and how much of it was logged. Each headline number that
 * can rank players is also the switch to its ranking. Never a nag to log more:
 * a stat the data cannot back is simply not offered.
 */
export function DaySummaryCard({
  day,
  leaders,
  squad,
  footer,
}: {
  day: DaySummary
  leaders: DayLeaders
  squad: Squad
  /** Under the ranking, e.g. the way to the day's full statistics. */
  footer?: ReactNode
}) {
  const stats = useMemo(() => dayStats(leaders, day.goals), [leaders, day.goals])
  const [chosen, setChosen] = useState<DayStat>('goals')
  const [expanded, setExpanded] = useState(false)
  /* A stat can vanish when a log is corrected: fall back instead of showing nothing. */
  const active = stats.includes(chosen) ? chosen : stats.at(0)
  const ranking = useMemo(
    () => (active === undefined ? [] : rankDay(leaders, active)),
    [leaders, active],
  )
  const switchable = stats.length > 1
  const listId = useId()

  function tile(stat: DayStat | undefined, value: number, label: MessageKey, testId?: string) {
    const content = (
      <>
        <span className="text-xs text-text-muted">
          <FormattedMessage id={label} />
        </span>
        <span className="font-display text-5xl leading-none" data-testid={testId}>
          {value}
        </span>
      </>
    )
    if (!switchable || stat === undefined || !stats.includes(stat)) {
      return <div className="flex flex-col-reverse gap-1 px-4 py-2">{content}</div>
    }
    const pressed = stat === active
    return (
      <button
        type="button"
        aria-pressed={pressed}
        aria-controls={listId}
        data-testid={`day-stat-${stat}`}
        onClick={() => {
          setChosen(stat)
        }}
        className={cn(
          'flex min-h-11 cursor-pointer flex-col-reverse items-start gap-1 rounded-lg border px-4 py-2 text-left',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action',
          pressed ? 'border-action bg-surface-muted' : 'border-transparent hover:bg-surface-muted',
        )}
      >
        {content}
      </button>
    )
  }

  const shown = expanded ? ranking : ranking.slice(0, shownRows)
  const hidden = ranking.length - shownRows

  return (
    <Card className="flex flex-col gap-3" data-testid="day-summary">
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="day.title" />
        </h2>
        <Badge>
          <FormattedMessage id={`day.detail.${day.detail}`} />
        </Badge>
      </div>
      {/* Sized to their numbers: they share a line while they fit and wrap only when they do not. */}
      <div
        className="-mx-2 flex flex-wrap gap-1"
        role={switchable ? 'group' : undefined}
        aria-labelledby={switchable ? `${listId}-label` : undefined}
      >
        {switchable ? (
          <span id={`${listId}-label`} className="sr-only">
            <FormattedMessage id="day.stat" />
          </span>
        ) : null}
        {tile('goals', day.goals, 'day.goals', 'day-goals')}
        {day.matches === 0 ? null : tile('wins', day.matches, 'day.matches')}
        {leaders.assists === 0 ? null : tile('assists', leaders.assists, 'day.assists')}
        {leaders.cards === 0 ? null : tile('cards', leaders.cards, 'day.cards')}
      </div>
      {active === undefined || ranking.length === 0 ? null : (
        <div id={listId} className="flex flex-col gap-1">
          {switchable ? (
            <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
              <FormattedMessage id={captionOf[active]} />
            </h3>
          ) : null}
          <ol className="divide-y divide-border text-sm" data-testid="day-ranking">
            {shown.map((row) => (
              <li key={row.playerId} className="flex justify-between gap-3 py-1.5">
                <span className="min-w-0 truncate font-semibold">
                  {nameOf(squad, row.playerId)}
                </span>
                <span className="shrink-0 text-right tabular-nums">
                  <RowValue row={row} stat={active} />
                </span>
              </li>
            ))}
          </ol>
          {hidden > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              className="self-start px-0"
              aria-expanded={expanded}
              aria-controls={listId}
              data-testid="day-ranking-more"
              onClick={() => {
                setExpanded(!expanded)
              }}
            >
              {expanded ? (
                <FormattedMessage id="day.less" />
              ) : (
                <FormattedMessage id="day.more" values={{ count: hidden }} />
              )}
            </Button>
          ) : null}
        </div>
      )}
      {footer}
    </Card>
  )
}

function RowValue({ row, stat }: { row: DayPlayerRow; stat: DayStat }): ReactNode {
  switch (stat) {
    case 'goals':
      return <FormattedMessage id="common.goals" values={{ count: row.goals }} />
    case 'assists':
      return <FormattedMessage id="day.row.assists" values={{ count: row.assists }} />
    case 'wins':
      return <FormattedMessage id="day.row.wins" values={{ won: row.won, games: row.games }} />
    case 'cards':
      return (
        <>
          {row.yellow > 0 ? (
            <FormattedMessage id="day.row.yellow" values={{ count: row.yellow }} />
          ) : null}
          {row.yellow > 0 && row.red > 0 ? dot : null}
          {row.red > 0 ? <FormattedMessage id="day.row.red" values={{ count: row.red }} /> : null}
        </>
      )
  }
}
