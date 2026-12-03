import { useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'

/* A 360 wide box, so the axis names fit outside the web. */
const width = 360
const height = 310
const centre = { x: width / 2, y: height / 2 }
const reach = 112
const rings = [25, 50, 75, 100]

function pointAt(index: number, count: number, value: number): { x: number; y: number } {
  const angle = (index / count) * 2 * Math.PI - Math.PI / 2
  const distance = (value / 100) * reach
  return { x: centre.x + Math.cos(angle) * distance, y: centre.y + Math.sin(angle) * distance }
}

function outline(values: readonly number[]): string {
  return values
    .map((value, index) => {
      const { x, y } = pointAt(index, values.length, value)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
}

/** The slice of the web an axis owns, out past its name: where pointing at it shows its values. */
function wedge(index: number, count: number): string {
  const corners = [
    centre,
    pointAt(index - 0.5, count, 135),
    pointAt(index, count, 135),
    pointAt(index + 0.5, count, 135),
  ]
  return corners.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
}

/**
 * Both series are told apart by line style as well as by colour. The same
 * colour marks a series wherever the two are compared: its key, its bars.
 */
export const seriesStyle = [
  {
    line: 'stroke-kit-blue',
    area: 'fill-kit-blue',
    swatch: 'border-kit-blue',
    dot: 'bg-kit-blue',
    bar: 'text-kit-blue',
  },
  {
    line: 'stroke-kit-orange',
    area: 'fill-kit-orange',
    swatch: 'border-dashed border-kit-orange',
    dot: 'bg-kit-orange',
    bar: 'text-kit-orange',
  },
] as const

type Series = readonly (number | null)[]

/** One axis's values for both, as the team comparison shows them. */
function AxisCard({
  title,
  names,
  values,
}: {
  title: string
  names: readonly string[]
  values: readonly (number | null)[]
}) {
  const format = useFormat()
  return (
    <div className="flex min-w-40 flex-col gap-1.5">
      <p className="font-semibold">{title}</p>
      {names.map((name, order) => (
        <p key={order} className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={cn('size-3 shrink-0 rounded-sm', seriesStyle[order]?.dot)}
          />
          <span className="min-w-0 flex-1 truncate">{name}</span>
          <span className="font-semibold tabular-nums">{format.score(values[order] ?? null)}</span>
        </p>
      ))}
    </div>
  )
}

/**
 * The main groups of up to two players over one web. A picture of the table
 * under it, which is what a screen reader gets. A series with an unknown
 * group has no outline, only its known points. Pointing at an axis shows its
 * name and both values; the table says the same to a keyboard.
 */
export function Radar({
  axes,
  titles = axes,
  names = [],
  series,
}: {
  /** Short names, drawn at the ends of the axes. */
  axes: readonly string[]
  /** Full names, for the axis pointed at. */
  titles?: readonly string[]
  /** Whose each series is, in order. */
  names?: readonly (string | undefined)[]
  series: readonly (Series | undefined)[]
}) {
  const intl = useIntl()
  const shown = series.flatMap((values, order) => {
    const name = names[order]
    return values && name !== undefined ? [{ name, values }] : []
  })
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={intl.formatMessage({ id: 'compare.radar' })}
      data-testid="compare-radar"
      className="w-full"
    >
      {rings.map((ring) => (
        <polygon
          key={ring}
          points={outline(axes.map(() => ring))}
          className="fill-none stroke-border"
        />
      ))}
      {axes.map((axis, index) => {
        const end = pointAt(index, axes.length, 100)
        const label = pointAt(index, axes.length, 119)
        const anchor = label.x < centre.x - 5 ? 'end' : label.x > centre.x + 5 ? 'start' : 'middle'
        return (
          <g key={axis}>
            <line x1={centre.x} y1={centre.y} x2={end.x} y2={end.y} className="stroke-border" />
            <text
              x={label.x}
              y={label.y}
              textAnchor={anchor}
              dominantBaseline="middle"
              className="fill-text text-xs font-semibold"
            >
              {axis}
            </text>
          </g>
        )
      })}
      {series.map((values, order) => {
        const style = seriesStyle[order]
        if (!values || !style) return null
        const known = values.filter((value) => value !== null)
        const closed = known.length === values.length
        return (
          <g key={style.line} className="pointer-events-none">
            {closed ? (
              <polygon
                points={outline(known)}
                strokeWidth={3}
                strokeDasharray={order === 0 ? undefined : '7 5'}
                fillOpacity={0.15}
                className={cn(style.line, style.area)}
              />
            ) : null}
            {values.map((value, index) => {
              if (value === null) return null
              const { x, y } = pointAt(index, values.length, value)
              return <circle key={index} cx={x} cy={y} r={3.5} className={style.area} />
            })}
          </g>
        )
      })}
      {shown.length === 0
        ? null
        : axes.map((axis, index) => (
            /* Over everything, see-through: the slice lights up while pointed at. */
            <Tooltip
              key={axis}
              side="top"
              card={
                <AxisCard
                  title={titles[index] ?? axis}
                  names={shown.map((each) => each.name)}
                  values={shown.map((each) => each.values[index] ?? null)}
                />
              }
            >
              <polygon
                points={wedge(index, axes.length)}
                data-testid={`compare-radar-axis-${index}`}
                className="fill-text opacity-0 hover:opacity-5"
              />
            </Tooltip>
          ))}
    </svg>
  )
}
