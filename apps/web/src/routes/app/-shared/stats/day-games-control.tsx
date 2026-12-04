import {
  inDayGames,
  mostGames,
  everyDayGame,
  type DayGamesFilter,
  type GroupStats,
} from '@repo/domain'
import { ChevronDown } from 'lucide-react'
import { useId, useMemo, useState, type ReactElement } from 'react'
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { Popover } from '@/components/ui/popover'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { colon, space } from '@/lib/punctuation'
import { SmallChip } from '../data-table/chips'
import { FilterHelp } from './filter-help'

/*
 * Who one pelada's lists hold, by how many of the day's matches each one
 * played: at least some, at most some, or both. Wide, a facet button opens
 * the choices beside it; on a phone the same button opens them in a sheet.
 * Its "?" says what it comes to. A day without lineups has no matches to
 * count, so only the "?" is offered there.
 */

/** The filter in a few words, for its button and for a shared card's label. */
export function dayGamesLabel(intl: IntlShape, filter: DayGamesFilter): string {
  const { min, max } = filter
  if (min !== undefined && max !== undefined) {
    return min === max
      ? intl.formatMessage({ id: 'stats.dayGames.count' }, { count: min })
      : intl.formatMessage({ id: 'stats.dayGames.label.between' }, { min, max })
  }
  if (min !== undefined) {
    return intl.formatMessage({ id: 'stats.dayGames.label.atLeast' }, { count: min })
  }
  if (max !== undefined) {
    return intl.formatMessage({ id: 'stats.dayGames.label.atMost' }, { count: max })
  }
  return intl.formatMessage({ id: 'stats.dayGames.all' })
}

/** Whether the day can be filtered by matches at all: some lineup, and someone with two. */
export function dayGamesOffered(stats: GroupStats): boolean {
  return stats.totals.lineupMatches > 0 && mostGames(stats) >= 2
}

export function DayGamesControl({
  stats,
  filter,
  onChange,
}: {
  /** The day's statistics, before the filter. */
  stats: GroupStats
  filter: DayGamesFilter
  onChange: (filter: DayGamesFilter) => void
}) {
  const intl = useIntl()
  const [popover, setPopover] = useState(false)
  const [sheet, setSheet] = useState(false)
  const title = intl.formatMessage({ id: 'stats.dayGames' })
  const on = filter.min !== undefined || filter.max !== undefined
  const value = dayGamesLabel(intl, filter)
  const offered = dayGamesOffered(stats)

  const help = (
    <FilterHelp
      label={intl.formatMessage({ id: 'stats.games.help' })}
      title={intl.formatMessage({ id: 'stats.games.oneDay.title' })}
      testId="stats-filters-games-help"
    >
      <p className="text-text-muted" data-testid="stats-filters-games-summary">
        {offered ? (
          <>
            <FormattedMessage id="stats.dayGames.help" />
            {space}
            <Summary stats={stats} filter={filter} />
          </>
        ) : (
          <FormattedMessage id="stats.games.oneDay" values={{ count: stats.players.size }} />
        )}
      </p>
    </FilterHelp>
  )
  if (!offered) return <div className="-ml-2 flex">{help}</div>

  function trigger(onClick?: () => void): ReactElement<Record<string, unknown>> {
    return (
      <button
        type="button"
        data-testid="stats-filter-day-games"
        aria-haspopup="dialog"
        className={cn(chipClass(on), 'shrink-0')}
        {...(onClick === undefined ? {} : { onClick })}
      >
        {/* A phone has room for the short name only, and none once the value says it all. */}
        <span
          className={cn('font-normal', on ? 'text-on-action max-md:sr-only' : 'text-text-muted')}
        >
          <span className="hidden md:inline">{title}</span>
          <span className="md:hidden">
            <FormattedMessage id="stats.dayGames.short" />
          </span>
          <span className="sr-only">{colon}</span>
        </span>
        <span className="max-w-48 truncate">{value}</span>
        <ChevronDown aria-hidden="true" className="size-4" />
      </button>
    )
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1" data-testid="stats-day-games">
      {/* Wide: the choices beside the button, applied as they are touched. */}
      <span className="hidden md:inline-flex">
        <Popover
          trigger={trigger()}
          title={title}
          align="start"
          open={popover}
          onOpenChange={setPopover}
          className="w-md"
        >
          <Options stats={stats} filter={filter} onChange={onChange} />
        </Popover>
      </span>
      {/* Phone: the same choices in a sheet, within the thumb's reach. */}
      <span className="inline-flex md:hidden">
        {trigger(() => {
          setSheet(true)
        })}
      </span>
      {help}
      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={sheet}
        onOpenChange={setSheet}
        title={title}
        testId="stats-day-games-sheet"
        footer={
          <div className="flex gap-2">
            <Button
              variant="ghost"
              className="shrink-0"
              disabled={!on}
              onClick={() => {
                onChange(everyDayGame)
              }}
              data-testid="stats-day-games-clear"
            >
              <FormattedMessage id="stats.filters.clear" />
            </Button>
            <Button
              className="min-w-0 flex-1"
              onClick={() => {
                setSheet(false)
              }}
              data-testid="stats-day-games-done"
            >
              <FormattedMessage id="stats.filters.done" />
            </Button>
          </div>
        }
      >
        <Options stats={stats} filter={filter} onChange={onChange} />
      </Sheet>
    </div>
  )
}

/**
 * Each end as chips, from everyone up to the most anyone played. Picking one
 * end past the other lets the other go, so the range never runs backwards.
 */
function Options({
  stats,
  filter,
  onChange,
}: {
  stats: GroupStats
  filter: DayGamesFilter
  onChange: (filter: DayGamesFilter) => void
}) {
  const intl = useIntl()
  const minId = useId()
  const maxId = useId()
  const most = mostGames(stats)
  const counts = Array.from({ length: most }, (_, index) => index + 1)

  function setMin(min: number | undefined): void {
    const max =
      min !== undefined && filter.max !== undefined && filter.max < min ? undefined : filter.max
    onChange({
      ...(min === undefined ? {} : { min }),
      ...(max === undefined ? {} : { max }),
    })
  }
  function setMax(max: number | undefined): void {
    const min =
      max !== undefined && filter.min !== undefined && filter.min > max ? undefined : filter.min
    onChange({
      ...(min === undefined ? {} : { min }),
      ...(max === undefined ? {} : { max }),
    })
  }

  return (
    <div className="flex flex-col gap-4" data-testid="stats-day-games-options">
      <section aria-labelledby={minId} className="flex flex-col gap-2">
        <h3 id={minId} className="text-sm font-semibold">
          <FormattedMessage id="stats.dayGames.atLeast" />
        </h3>
        <div className="flex flex-wrap gap-2">
          <SmallChip
            active={filter.min === undefined}
            testId="stats-day-games-min-all"
            onClick={() => {
              setMin(undefined)
            }}
          >
            <FormattedMessage id="stats.dayGames.all" />
          </SmallChip>
          {counts.slice(1).map((count) => (
            <SmallChip
              key={count}
              active={filter.min === count}
              testId={`stats-day-games-min-${String(count)}`}
              onClick={() => {
                setMin(count)
              }}
            >
              <span aria-hidden="true">{count}</span>
              <span className="sr-only">
                {intl.formatMessage({ id: 'stats.dayGames.count' }, { count })}
              </span>
            </SmallChip>
          ))}
        </div>
      </section>
      <section aria-labelledby={maxId} className="flex flex-col gap-2">
        <h3 id={maxId} className="text-sm font-semibold">
          <FormattedMessage id="stats.dayGames.atMost" />
        </h3>
        <div className="flex flex-wrap gap-2">
          <SmallChip
            active={filter.max === undefined}
            testId="stats-day-games-max-none"
            onClick={() => {
              setMax(undefined)
            }}
          >
            <FormattedMessage id="stats.dayGames.noLimit" />
          </SmallChip>
          {counts.slice(0, -1).map((count) => (
            <SmallChip
              key={count}
              active={filter.max === count}
              testId={`stats-day-games-max-${String(count)}`}
              onClick={() => {
                setMax(count)
              }}
            >
              <span aria-hidden="true">{count}</span>
              <span className="sr-only">
                {intl.formatMessage({ id: 'stats.dayGames.count' }, { count })}
              </span>
            </SmallChip>
          ))}
        </div>
      </section>
      <p className="text-sm text-text-muted" aria-live="polite">
        <Summary stats={stats} filter={filter} />
      </p>
    </div>
  )
}

/** "12 de 19 jogadores na faixa · o dia teve 8 partidas": what the choice comes to. */
function Summary({ stats, filter }: { stats: GroupStats; filter: DayGamesFilter }) {
  const inside = useMemo(() => {
    if (filter.min === undefined && filter.max === undefined) return stats.players.size
    let count = 0
    for (const row of stats.players.values()) if (inDayGames(row.games, filter)) count += 1
    return count
  }, [stats.players, filter])
  return (
    <FormattedMessage
      id="stats.dayGames.summary"
      values={{ inside, total: stats.players.size, matches: stats.totals.matches }}
    />
  )
}
