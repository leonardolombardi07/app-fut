import { type Occasion } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { type OpenDay } from './day-panel'
import { occasionLink } from './occasion'

/** One bar: a day, its value (`null` where nobody counted), and how it reads. */
export type DayBar = {
  key: string
  occasion: Occasion
  startsAt: string
  value: number | null
  /** The value as it is read, shown above the bar. */
  text: string
  /** The bar's name and tooltip. */
  label: string
}

/**
 * One bar per day, tallest at the biggest. Each bar is a link to its day and
 * a tall target; the value is in its name and in a tooltip. Sizes follow the
 * nearest `@container`.
 */
export function DayChart({
  bars,
  openDay,
}: {
  bars: readonly DayBar[]
  /** Opens a bar's day beside the screen; else the bar leads to its page. */
  openDay?: OpenDay
}) {
  const intl = useIntl()
  const format = useFormat()
  /* Not 1 as a floor: a rate such as goals per match can sit below it. */
  const max = Math.max(Number.EPSILON, ...bars.map((bar) => bar.value ?? 0))
  const labelled = bars.length <= 16
  return (
    /* A bar never grows wider than a finger: a few days sit centred instead of filling the card. */
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <ol
        className="flex h-40 items-stretch justify-center gap-0.5 @xl:gap-1"
        data-testid="stats-day-chart"
      >
        {bars.map((bar) => {
          const height = bar.value === null ? 0 : Math.max(2, (bar.value / max) * 100)
          return (
            <li key={bar.key} className="flex max-w-16 min-w-0 flex-1">
              <Tooltip label={bar.label}>
                <Link
                  {...occasionLink(bar.occasion)}
                  {...(openDay === undefined ? {} : { onClick: openDay(bar.occasion) })}
                  aria-label={bar.label}
                  className="group flex min-w-0 flex-1 flex-col justify-end gap-1 rounded-sm focus-visible:outline-2 focus-visible:outline-action"
                >
                  {labelled && bar.value !== null ? (
                    /* Too tight for numbers above every bar in a narrow card. */
                    <span className="hidden text-center text-xs font-semibold whitespace-nowrap text-text-muted tabular-nums @2xl:block">
                      {bar.text}
                    </span>
                  ) : null}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 10 100"
                    preserveAspectRatio="none"
                    className="min-h-0 w-full flex-1"
                  >
                    {bar.value === null ? (
                      <line
                        x1={0}
                        x2={10}
                        y1={99}
                        y2={99}
                        strokeDasharray="2 2"
                        vectorEffect="non-scaling-stroke"
                        className="stroke-text-muted"
                      />
                    ) : (
                      <rect
                        x={0}
                        y={100 - height}
                        width={10}
                        height={height}
                        className="fill-action group-hover:opacity-80"
                      />
                    )}
                  </svg>
                </Link>
              </Tooltip>
            </li>
          )
        })}
      </ol>
      <div
        aria-hidden="true"
        className="flex justify-center gap-0.5 border-t border-border pt-1 @xl:gap-1"
      >
        {bars.map((bar, index) => {
          const previous = bars[index - 1]
          const month = intl.formatDate(bar.startsAt, { month: 'short' })
          const newMonth =
            previous === undefined ||
            intl.formatDate(previous.startsAt, { month: 'short' }) !== month
          return (
            <span
              key={bar.key}
              className="max-w-16 min-w-0 flex-1 overflow-visible text-center text-xs whitespace-nowrap text-text-muted"
            >
              {/* Every date where there is room; in a narrow card, only where a month starts. */}
              {labelled ? (
                <span className="hidden @2xl:inline">{format.date(bar.startsAt)}</span>
              ) : null}
              <span className={cn(labelled && '@2xl:hidden')}>{newMonth ? month : null}</span>
            </span>
          )
        })}
      </div>
    </div>
  )
}
