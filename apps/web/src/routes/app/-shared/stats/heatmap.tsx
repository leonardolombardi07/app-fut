import { type Occasion } from '@repo/domain'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { Link } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { localDay } from '@/lib/local-time'
import { type OpenDay } from './day-panel'
import { useMinimumUnit } from './metric-scope'
import { occasionLink } from './occasion'

/* Sequential, one hue: more is darker. Level 0 is a day with nothing to count. */
const levels = ['bg-action/20', 'bg-action/45', 'bg-action/70', 'bg-action'] as const
const cellClass = 'size-3 shrink-0 rounded-xs @xl:size-4'
/* Told apart by shape as well as colour: outlined, dashed. */
const missedClass = 'border-2 border-text-muted'
const unknownClass = 'border border-dashed border-text-muted'

function levelOf(value: number, max: number): string {
  const index = Math.min(levels.length - 1, Math.ceil((value / max) * levels.length) - 1)
  return levels[Math.max(0, index)] ?? levels[0]
}

/**
 * What a date of the calendar shows: its measure, nothing counted that day, or
 * (for one player) a day the group played without them.
 */
export type HeatValue = { kind: 'value'; value: number } | { kind: 'unknown' } | { kind: 'missed' }

export type HeatCell = {
  occasion: Occasion
  label: string
  value: HeatValue
  /** `false`: a day the viewer cannot open (a group they are not in), shown and not linked. */
  opens?: boolean
}

type Slot = { date: Date; key: string; inRange: boolean }

/** Weeks from Sunday, covering the days given and reaching today. */
function weeksOf(from: Date, to: Date): Slot[][] {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate() - from.getDay())
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate())
  const first = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  const weeks: Slot[][] = []
  for (
    let cursor = start;
    cursor <= end;
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 7)
  ) {
    const week: Slot[] = []
    for (let offset = 0; offset < 7; offset++) {
      const date = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + offset)
      week.push({ date, key: localDay(date), inRange: date >= first && date <= end })
    }
    weeks.push(week)
  }
  return weeks
}

/**
 * `cells` keyed by local day. The cells are smaller than a finger: the bars
 * beside them lead to the same days with tall targets, so the calendar is for
 * seeing, the bars for tapping.
 */
export function Heatmap({
  cells,
  from,
  to,
  openDay,
}: {
  cells: ReadonlyMap<string, HeatCell>
  from: Date
  to: Date
  /** Opens a cell's day beside the screen; else the cell leads to its page. */
  openDay?: OpenDay
}) {
  const minimumUnit = useMinimumUnit()
  const intl = useIntl()
  const scroller = useRef<HTMLDivElement>(null)
  const weeks = useMemo(() => weeksOf(from, to), [from, to])
  const values = [...cells.values()].map((cell) => cell.value)
  const max = Math.max(
    Number.EPSILON,
    ...values.map((value) => (value.kind === 'value' ? value.value : 0)),
  )
  const hasUnknown = values.some((value) => value.kind === 'unknown')
  const hasMissed = values.some((value) => value.kind === 'missed')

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
      <div ref={scroller} className="scroll-thin -mx-4 overflow-x-auto px-4 pb-1 @xl:mx-0 @xl:px-0">
        <div className="flex w-max gap-1">
          <div aria-hidden="true" className="flex flex-col gap-0.5 pt-5 pr-1 @xl:gap-1">
            {weekdays.map((name, index) => (
              <span
                key={name}
                className="flex h-3 items-center text-xs leading-none text-text-muted capitalize @xl:h-4"
              >
                {index % 2 === 1 ? name : null}
              </span>
            ))}
          </div>
          {weeks.map((week, column) => {
            const firstOfMonth = week.find((slot) => slot.inRange && slot.date.getDate() === 1)
            const month =
              firstOfMonth ?? (column === 0 ? week.find((slot) => slot.inRange) : undefined)
            return (
              <div key={week[0]?.key ?? column} className="flex flex-col gap-0.5 @xl:gap-1">
                <span
                  aria-hidden="true"
                  className="h-4 text-xs leading-none whitespace-nowrap text-text-muted capitalize"
                >
                  {month ? intl.formatDate(month.date, { month: 'short' }).replace('.', '') : null}
                </span>
                {week.map((slot) => {
                  if (!slot.inRange) return <span key={slot.key} className={cellClass} />
                  const cell = cells.get(slot.key)
                  if (!cell) {
                    return <span key={slot.key} className={cn(cellClass, 'bg-surface-muted')} />
                  }
                  const { value } = cell
                  const shade =
                    value.kind === 'value'
                      ? levelOf(value.value, max)
                      : value.kind === 'missed'
                        ? missedClass
                        : unknownClass
                  return (
                    <Tooltip key={slot.key} label={cell.label}>
                      {cell.opens === false ? (
                        <span
                          role="img"
                          aria-label={cell.label}
                          data-testid={`heatmap-${slot.key}`}
                          data-day={value.kind}
                          data-outside=""
                          className={cn(cellClass, 'block', shade)}
                        />
                      ) : (
                        <Link
                          {...occasionLink(cell.occasion)}
                          {...(openDay === undefined ? {} : { onClick: openDay(cell.occasion) })}
                          aria-label={cell.label}
                          data-testid={`heatmap-${slot.key}`}
                          data-day={value.kind}
                          className={cn(
                            cellClass,
                            'block focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action',
                            shade,
                          )}
                        />
                      )}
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
          <FormattedMessage id="stats.heatmap.none" values={{ unit: minimumUnit }} />
        </span>
        {hasMissed ? (
          <span className="flex items-center gap-1">
            <span className={cn(cellClass, missedClass)} />
            <FormattedMessage id="stats.heatmap.missed" />
          </span>
        ) : null}
        {hasUnknown ? (
          <span className="flex items-center gap-1">
            <span className={cn(cellClass, unknownClass)} />
            <FormattedMessage id="stats.heatmap.unknown" />
          </span>
        ) : null}
      </p>
    </div>
  )
}
