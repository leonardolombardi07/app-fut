import { type Occasion } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { type OpenDay } from './day-panel'
import { occasionLink } from './occasion'

/** `value` is `null` where nobody counted. */
export type DayBar = {
  key: string
  occasion: Occasion
  startsAt: string
  value: number | null
  /** Shown above the bar. */
  text: string
  /** The bar's name and tooltip. */
  label: string
  /** `false`: a day the viewer cannot open (a group they are not in), shown and not linked. */
  opens?: boolean
}

/** Sizes follow the nearest `@container`. */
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
          const opens = bar.opens !== false
          const figure = (
            <>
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
                    className={cn('fill-action', opens && 'group-hover:opacity-80')}
                  />
                )}
              </svg>
            </>
          )
          const barClass = 'flex min-w-0 flex-1 flex-col justify-end gap-1 rounded-sm'
          return (
            <li key={bar.key} className="flex max-w-16 min-w-0 flex-1">
              <Tooltip label={bar.label}>
                {opens ? (
                  <Link
                    {...occasionLink(bar.occasion)}
                    {...(openDay === undefined ? {} : { onClick: openDay(bar.occasion) })}
                    aria-label={bar.label}
                    className={cn(
                      barClass,
                      'group focus-visible:outline-2 focus-visible:outline-action',
                    )}
                  >
                    {figure}
                  </Link>
                ) : (
                  <div role="img" aria-label={bar.label} data-outside="" className={barClass}>
                    {figure}
                  </div>
                )}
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
