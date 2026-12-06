import { type Instant, type TimelinePoint } from '@repo/domain'
import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'

/** One player's line: its points, oldest first, and the colour class of its slot. */
export type Series = {
  id: string
  name: string
  points: readonly TimelinePoint[]
  /** Fixed by the series' place (1 to 3), never by rank: a player keeps their colour. */
  slot: 1 | 2 | 3
}

const strokes = { 1: 'stroke-series-1', 2: 'stroke-series-2', 3: 'stroke-series-3' } as const
const fills = { 1: 'fill-series-1', 2: 'fill-series-2', 3: 'fill-series-3' } as const
export const swatches = { 1: 'bg-series-1', 2: 'bg-series-2', 3: 'bg-series-3' } as const

const height = 220
const pad = { top: 12, right: 16, bottom: 24, left: 32 }
const tooltipWidth = 168

/** The value in force at a time: a snapshot holds until the next one. */
function valueAt(points: readonly TimelinePoint[], at: number): number | undefined {
  let value: number | undefined
  for (const point of points) {
    if (Date.parse(point.at) > at) break
    value = point.value
  }
  return value
}

/** A name that fits the tooltip, cut with an ellipsis. */
function shortName(name: string): string {
  return name.length > 16 ? name.slice(0, 15).concat('…') : name
}

/** Round bounds on a 5-point grid, so the ticks are clean numbers. */
function domainOf(values: readonly number[]): [number, number] {
  const low = Math.min(...values)
  const high = Math.max(...values)
  const from = Math.max(0, Math.floor((low - 2) / 5) * 5)
  const to = Math.min(100, Math.ceil((high + 2) / 5) * 5)
  return to - from < 10 ? [Math.max(0, to - 10), Math.max(to, 10)] : [from, to]
}

function ticksOf([from, to]: [number, number]): number[] {
  const step = to - from > 40 ? 20 : to - from > 20 ? 10 : 5
  const ticks: number[] = []
  for (let value = from; value <= to; value += step) ticks.push(value)
  return ticks
}

/** Measures the element's width, so the chart draws in real pixels and its text never stretches. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.floor(entry.contentRect.width))
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [])
  return { ref, width }
}

/**
 * How numbers moved over time, one step line per player: a snapshot's value
 * holds until the next one, so the line steps rather than slopes. A dot marks
 * each save. Hovering shows everyone's value at the save nearest the pointer.
 * The list of snapshots beside it is its table view, so the chart itself is
 * hidden from assistive technology.
 */
export function HistoryChart({ series, end }: { series: readonly Series[]; end: Instant }) {
  const intl = useIntl()
  const format = useFormat()
  const { ref, width } = useWidth()
  const [hover, setHover] = useState<number>()
  const all = series.flatMap((each) => each.points)
  const earliest = all.reduce<number | undefined>((min, point) => {
    const at = Date.parse(point.at)
    return min === undefined || at < min ? at : min
  }, undefined)
  if (earliest === undefined) return null
  const first = earliest
  const last = Math.max(Date.parse(end), ...all.map((point) => Date.parse(point.at)))
  const span = Math.max(last - first, 24 * 60 * 60 * 1000)
  const domain = domainOf(all.map((point) => point.value))
  const plotWidth = Math.max(width - pad.left - pad.right, 1)
  const plotHeight = height - pad.top - pad.bottom
  function x(at: number): number {
    return pad.left + ((at - first) / span) * plotWidth
  }
  function y(value: number): number {
    return pad.top + (1 - (value - domain[0]) / (domain[1] - domain[0])) * plotHeight
  }
  /* The ends of the axis carry the year when the span crosses one. */
  const crossesYear = new Date(first).getFullYear() !== new Date(last).getFullYear()
  function edgeDate(at: number): string {
    return intl.formatDate(at, {
      day: 'numeric',
      month: 'short',
      ...(crossesYear ? { year: 'numeric' } : {}),
    })
  }
  const times = [...new Set(all.map((point) => Date.parse(point.at)))].sort((a, b) => a - b)

  function onPointerMove(event: PointerEvent<SVGSVGElement>): void {
    const box = event.currentTarget.getBoundingClientRect()
    const at = first + ((event.clientX - box.left - pad.left) / plotWidth) * span
    let nearest: number | undefined
    for (const time of times) {
      if (nearest === undefined || Math.abs(time - at) < Math.abs(nearest - at)) nearest = time
    }
    setHover(nearest)
  }

  const hovered =
    hover === undefined
      ? []
      : series.flatMap((each) => {
          const value = valueAt(each.points, hover)
          return value === undefined ? [] : [{ ...each, value }]
        })
  const tooltipX =
    hover === undefined
      ? 0
      : x(hover) + 12 + tooltipWidth > width
        ? x(hover) - 12 - tooltipWidth
        : x(hover) + 12
  const tooltipHeight = 28 + hovered.length * 20

  return (
    <div ref={ref} className="w-full" data-testid="attribute-history-chart">
      {width === 0 ? (
        <div className="h-55" />
      ) : (
        <svg
          aria-hidden="true"
          width={width}
          height={height}
          className="block touch-pan-y"
          onPointerMove={onPointerMove}
          onPointerDown={onPointerMove}
          onPointerLeave={() => {
            setHover(undefined)
          }}
        >
          {ticksOf(domain).map((tick) => (
            <g key={tick}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y(tick)}
                y2={y(tick)}
                className="stroke-border"
                strokeWidth={1}
              />
              <text
                x={pad.left - 8}
                y={y(tick)}
                dy="0.32em"
                textAnchor="end"
                className="fill-text-muted text-xs tabular-nums"
              >
                {format.score(tick)}
              </text>
            </g>
          ))}
          <text x={pad.left} y={height - 6} className="fill-text-muted text-xs">
            {edgeDate(first)}
          </text>
          <text
            x={width - pad.right}
            y={height - 6}
            textAnchor="end"
            className="fill-text-muted text-xs"
          >
            {edgeDate(last)}
          </text>
          {series.map((each) => {
            const steps = each.points.flatMap((point, index) => {
              const at = Date.parse(point.at)
              const next = each.points[index + 1]
              const until = next === undefined ? last : Date.parse(next.at)
              return [
                `${x(at).toFixed(1)},${y(point.value).toFixed(1)}`,
                `${x(until).toFixed(1)},${y(point.value).toFixed(1)}`,
              ]
            })
            return (
              <g key={each.id}>
                <polyline
                  points={steps.join(' ')}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  className={cn('fill-none', strokes[each.slot])}
                />
                {each.points.map((point) => (
                  <circle
                    key={point.at}
                    cx={x(Date.parse(point.at))}
                    cy={y(point.value)}
                    r={4}
                    strokeWidth={2}
                    className={cn('stroke-surface', fills[each.slot])}
                  />
                ))}
              </g>
            )
          })}
          {hover === undefined || hovered.length === 0 ? null : (
            <g>
              <line
                x1={x(hover)}
                x2={x(hover)}
                y1={pad.top}
                y2={height - pad.bottom}
                className="stroke-text-muted"
                strokeWidth={1}
              />
              <rect
                x={tooltipX}
                y={pad.top}
                width={tooltipWidth}
                height={tooltipHeight}
                rx={8}
                className="fill-surface stroke-border"
              />
              <text x={tooltipX + 10} y={pad.top + 18} className="fill-text-muted text-xs">
                {format.shortDay(new Date(hover).toISOString())}
              </text>
              {hovered.map((each, index) => (
                <g key={each.id}>
                  <circle
                    cx={tooltipX + 14}
                    cy={pad.top + 34 + index * 20}
                    r={4}
                    className={fills[each.slot]}
                  />
                  <text
                    x={tooltipX + 24}
                    y={pad.top + 34 + index * 20}
                    dy="0.32em"
                    className="fill-text text-xs"
                  >
                    {shortName(each.name)}
                  </text>
                  <text
                    x={tooltipX + tooltipWidth - 10}
                    y={pad.top + 34 + index * 20}
                    dy="0.32em"
                    textAnchor="end"
                    className="fill-text text-xs font-semibold tabular-nums"
                  >
                    {format.score(each.value)}
                  </text>
                </g>
              ))}
            </g>
          )}
        </svg>
      )}
    </div>
  )
}
