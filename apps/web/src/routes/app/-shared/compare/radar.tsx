import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'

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

/** Both series are told apart by line style as well as by colour. */
export const seriesStyle = [
  { line: 'stroke-kit-blue', area: 'fill-kit-blue', swatch: 'border-kit-blue' },
  { line: 'stroke-kit-orange', area: 'fill-kit-orange', swatch: 'border-dashed border-kit-orange' },
] as const

type Series = readonly (number | null)[]

/**
 * The main groups of up to two players over one web. A picture of the table
 * under it, which is what a screen reader gets. A series with an unknown
 * group has no outline, only its known points.
 */
export function Radar({
  axes,
  series,
}: {
  axes: readonly string[]
  series: readonly (Series | undefined)[]
}) {
  const intl = useIntl()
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
          <g key={style.line}>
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
    </svg>
  )
}
