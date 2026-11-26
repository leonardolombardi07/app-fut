import { useCallback, useLayoutEffect, useMemo, useRef } from 'react'
import { Link } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { localDay } from '@/lib/local-time'
import { measureOf, type DayMeasure } from './measure'
import { occasionLink, type DatedDay } from './occasion'

/* Sequential, one hue: more is darker. Level 0 is a day with nothing to count. */
const levels = ['bg-action/20', 'bg-action/45', 'bg-action/70', 'bg-action'] as const
const cellClass = 'size-3 shrink-0 rounded-xs md:size-4'

function levelOf(value: number, max: number): string {
  const index = Math.min(levels.length - 1, Math.ceil((value / max) * levels.length) - 1)
  return levels[Math.max(0, index)] ?? levels[0]
}

type Cell = { date: Date; key: string; inRange: boolean }

/** Weeks from Sunday, covering the days given and reaching today. */
function weeksOf(from: Date, to: Date): Cell[][] {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate() - from.getDay())
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate())
  const first = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  const weeks: Cell[][] = []
  for (
    let cursor = start;
    cursor <= end;
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 7)
  ) {
    const week: Cell[] = []
    for (let offset = 0; offset < 7; offset++) {
      const date = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + offset)
      week.push({ date, key: localDay(date), inRange: date >= first && date <= end })
    }
    weeks.push(week)
  }
  return weeks
}

/**
 * The period as a calendar, a column per week: how regularly the group plays
 * and which days were big. A phone scrolls it sideways, starting at today.
 * Every day with a pelada is a link with its numbers in its name. The cells
 * are smaller than a finger: the bars below lead to the same days with tall
 * targets, so the calendar is for seeing, the bars for tapping.
 */
export function Heatmap({
  days,
  measure,
  from,
  to,
}: {
  days: readonly DatedDay[]
  measure: DayMeasure
  from: Date
  to: Date
}) {
  const intl = useIntl()
  const format = useFormat()
  const scroller = useRef<HTMLDivElement>(null)
  const weeks = useMemo(() => weeksOf(from, to), [from, to])
  /* A pelada and a championship's games on one date share the cell. */
  const byDay = useMemo(() => {
    const map = new Map<string, DatedDay[]>()
    for (const day of days) {
      const key = localDay(new Date(day.startsAt))
      const list = map.get(key)
      if (list) list.push(day)
      else map.set(key, [day])
    }
    return map
  }, [days])
  const valueOf = useCallback(
    (list: readonly DatedDay[]): number | null => {
      const known = list.flatMap((day) => {
        const value = measureOf(day, measure)
        return value === null ? [] : [value]
      })
      return known.length === 0 ? null : known.reduce((sum, value) => sum + value, 0)
    },
    [measure],
  )
  const cells = [...byDay.values()]
  const max = Math.max(1, ...cells.map((list) => valueOf(list) ?? 0))
  const hasUnknown = cells.some((list) => valueOf(list) === null)

  /* The latest weeks are what people look for. */
  useLayoutEffect(() => {
    const element = scroller.current
    if (element) element.scrollLeft = element.scrollWidth
  }, [weeks])

  /* Sunday to Saturday, from a week known to start on a Sunday. */
  const weekdays = Array.from({ length: 7 }, (_, index) =>
    intl.formatDate(new Date(2024, 0, 7 + index), { weekday: 'short' }).replace('.', ''),
  )

  return (
    <div className="flex flex-col gap-2" data-testid="stats-heatmap">
      <div ref={scroller} className="scroll-thin -mx-4 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
        <div className="flex w-max gap-1">
          <div aria-hidden="true" className="flex flex-col gap-0.5 pt-5 pr-1 md:gap-1">
            {weekdays.map((name, index) => (
              <span
                key={name}
                className="flex h-3 items-center text-xs leading-none text-text-muted capitalize md:h-4"
              >
                {index % 2 === 1 ? name : null}
              </span>
            ))}
          </div>
          {weeks.map((week, column) => {
            const firstOfMonth = week.find((cell) => cell.inRange && cell.date.getDate() === 1)
            const label =
              firstOfMonth ?? (column === 0 ? week.find((cell) => cell.inRange) : undefined)
            return (
              <div key={week[0]?.key ?? column} className="flex flex-col gap-0.5 md:gap-1">
                <span
                  aria-hidden="true"
                  className="h-4 text-xs leading-none whitespace-nowrap text-text-muted capitalize"
                >
                  {label ? intl.formatDate(label.date, { month: 'short' }).replace('.', '') : null}
                </span>
                {week.map((cell) => {
                  if (!cell.inRange) return <span key={cell.key} className={cellClass} />
                  const list = byDay.get(cell.key)
                  const day = list?.[0]
                  if (!list || !day) {
                    return <span key={cell.key} className={cn(cellClass, 'bg-surface-muted')} />
                  }
                  const value = valueOf(list)
                  const label = intl.formatMessage(
                    { id: `stats.chart.bar.${measure}` },
                    {
                      day: format.shortDay(day.startsAt),
                      count: value ?? 0,
                      known: value === null ? 'no' : 'yes',
                    },
                  )
                  return (
                    <Tooltip key={cell.key} label={label}>
                      <Link
                        {...occasionLink(day.occasion)}
                        aria-label={label}
                        data-testid={`heatmap-${cell.key}`}
                        className={cn(
                          cellClass,
                          'block focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action',
                          value === null
                            ? 'border border-dashed border-text-muted'
                            : levelOf(value, max),
                        )}
                      />
                    </Tooltip>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
      <p
        aria-hidden="true"
        className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted"
      >
        <span className="flex items-center gap-1">
          <FormattedMessage id="stats.heatmap.less" />
          {levels.map((level) => (
            <span key={level} className={cn(cellClass, level)} />
          ))}
          <FormattedMessage id="stats.heatmap.more" />
        </span>
        <span className="flex items-center gap-1">
          <span className={cn(cellClass, 'bg-surface-muted')} />
          <FormattedMessage id="stats.heatmap.none" />
        </span>
        {hasUnknown ? (
          <span className="flex items-center gap-1">
            <span className={cn(cellClass, 'border border-dashed border-text-muted')} />
            <FormattedMessage id="stats.heatmap.unknown" />
          </span>
        ) : null}
      </p>
    </div>
  )
}
