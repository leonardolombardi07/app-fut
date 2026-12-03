import { useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'

type Point = { x: number; y: number }

/**
 * How the web is drawn. A few axes have their names written flat at their
 * ends, in a 360 wide box so they fit outside the web. Many axes have short
 * names written along them, outwards, so neighbours never overlap however
 * many there are.
 */
type Geometry = {
  width: number
  height: number
  centre: Point
  /** The length of an axis, at 100. */
  reach: number
  /** Where an axis's name starts, in the axis's own units. */
  label: number
  /** How far out pointing at an axis still counts: over its name. */
  hit: number
  dense: boolean
}

const sparse: Geometry = {
  width: 360,
  height: 310,
  centre: { x: 180, y: 155 },
  reach: 112,
  label: 119,
  hit: 135,
  dense: false,
}

const dense: Geometry = {
  width: 360,
  height: 360,
  centre: { x: 180, y: 180 },
  reach: 132,
  label: 105,
  hit: 134,
  dense: true,
}

/** More axes than this and flat names would run into each other. */
const flatAxes = 8

const rings = [25, 50, 75, 100]

function angleAt(index: number, count: number): number {
  return (index / count) * 2 * Math.PI - Math.PI / 2
}

function pointAt(shape: Geometry, index: number, count: number, value: number): Point {
  const angle = angleAt(index, count)
  const distance = (value / 100) * shape.reach
  return {
    x: shape.centre.x + Math.cos(angle) * distance,
    y: shape.centre.y + Math.sin(angle) * distance,
  }
}

function pointsText(points: readonly Point[]): string {
  return points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
}

function outline(shape: Geometry, values: readonly number[]): string {
  return pointsText(values.map((value, index) => pointAt(shape, index, values.length, value)))
}

/** Halfway along the ring's edge between two neighbouring axes. */
function edgeMiddle(shape: Geometry, index: number, count: number): Point {
  const from = pointAt(shape, index, count, 100)
  const to = pointAt(shape, index + 1, count, 100)
  return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
}

/** The slice of the web an axis owns, out past its name: where pointing at it shows its values. */
function wedge(shape: Geometry, index: number, count: number): string {
  return pointsText([
    shape.centre,
    pointAt(shape, index - 0.5, count, shape.hit),
    pointAt(shape, index, count, shape.hit),
    pointAt(shape, index + 0.5, count, shape.hit),
  ])
}

/** The part of the web a run of axes covers, from the edge before its first to the edge after its last. */
function sector(shape: Geometry, first: number, last: number, count: number): string {
  const corners: Point[] = [shape.centre, edgeMiddle(shape, first - 1, count)]
  for (let index = first; index <= last; index += 1) corners.push(pointAt(shape, index, count, 100))
  corners.push(edgeMiddle(shape, last, count))
  return pointsText(corners)
}

/** Runs of neighbouring axes that share a band, in order. */
function bandRuns(bands: readonly number[]): { first: number; last: number }[] {
  const runs: { first: number; last: number }[] = []
  bands.forEach((band, index) => {
    const run = runs.at(-1)
    if (run && bands[run.last] === band) run.last = index
    else runs.push({ first: index, last: index })
  })
  return runs
}

/**
 * The known points of a series in runs of neighbours, joined round the web
 * where the first and last axes are both known. A gap breaks the line rather
 * than drawing a value nobody gave.
 */
function knownRuns(values: readonly (number | null)[]): number[][] {
  const runs: number[][] = []
  let run: number[] = []
  values.forEach((value, index) => {
    if (value === null) {
      if (run.length > 0) runs.push(run)
      run = []
    } else run.push(index)
  })
  if (run.length > 0) runs.push(run)
  const first = runs[0]
  const last = runs.at(-1)
  if (runs.length > 1 && first && last && first[0] === 0 && last.at(-1) === values.length - 1) {
    runs[0] = [...last, ...first]
    runs.pop()
  }
  return runs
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
  kicker,
  title,
  names,
  values,
}: {
  /** What the axis belongs to, such as a detail's group. */
  kicker: string | undefined
  title: string
  names: readonly string[]
  values: readonly (number | null)[]
}) {
  const format = useFormat()
  return (
    <div className="flex min-w-40 flex-col gap-1.5">
      <p className="flex flex-col">
        {kicker === undefined ? null : <span className="text-xs text-text-muted">{kicker}</span>}
        <span className="font-semibold">{title}</span>
      </p>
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

/** An axis's name: flat at its end, or along it, outwards and never upside down, when many. */
function AxisName({
  shape,
  index,
  count,
  children,
}: {
  shape: Geometry
  index: number
  count: number
  children: string
}) {
  const at = pointAt(shape, index, count, shape.label)
  if (!shape.dense) {
    const anchor =
      at.x < shape.centre.x - 5 ? 'end' : at.x > shape.centre.x + 5 ? 'start' : 'middle'
    return (
      <text
        x={at.x}
        y={at.y}
        textAnchor={anchor}
        dominantBaseline="middle"
        className="fill-text text-xs font-semibold"
      >
        {children}
      </text>
    )
  }
  const degrees = (angleAt(index, count) * 180) / Math.PI
  /* On the left half the text turns round, so it reads from the outside in. */
  const left = at.x < shape.centre.x - 0.5
  return (
    <text
      x={at.x}
      y={at.y}
      transform={`rotate(${(left ? degrees + 180 : degrees).toFixed(1)} ${at.x.toFixed(1)} ${at.y.toFixed(1)})`}
      textAnchor={left ? 'end' : 'start'}
      dominantBaseline="middle"
      className="fill-text text-xs font-semibold"
    >
      {children}
    </text>
  )
}

/**
 * Up to two players over one web: the attribute groups, or every attribute
 * when many axes are given. A picture of the table under it, which is what a
 * screen reader gets. A series with an unknown axis has no area, only its
 * line between known neighbours and its known points. Pointing at an axis
 * shows its name and both values; the table says the same to a keyboard.
 */
export function Radar({
  axes,
  titles = axes,
  kickers,
  bands,
  names = [],
  series,
  label,
}: {
  /** Short names, drawn at the ends of the axes. */
  axes: readonly string[]
  /** Full names, for the axis pointed at. */
  titles?: readonly string[]
  /** What each axis belongs to, over its full name when pointed at. */
  kickers?: readonly (string | undefined)[]
  /** Which band each axis is in: neighbours in one band are shaded together, every other band. */
  bands?: readonly number[]
  /** Whose each series is, in order. */
  names?: readonly (string | undefined)[]
  series: readonly (Series | undefined)[]
  /** What the picture is, for a screen reader. */
  label?: string
}) {
  const intl = useIntl()
  const shape = axes.length > flatAxes ? dense : sparse
  const count = axes.length
  const shown = series.flatMap((values, order) => {
    const name = names[order]
    return values && name !== undefined ? [{ name, values }] : []
  })
  return (
    <svg
      viewBox={`0 0 ${shape.width} ${shape.height}`}
      role="img"
      aria-label={label ?? intl.formatMessage({ id: 'compare.radar' })}
      data-testid="compare-radar"
      data-dense={shape.dense}
      className="w-full"
    >
      {bands === undefined
        ? null
        : bandRuns(bands).map((run, order) =>
            order % 2 === 1 ? (
              <polygon
                key={run.first}
                points={sector(shape, run.first, run.last, count)}
                className="fill-surface-muted"
              />
            ) : null,
          )}
      {rings.map((ring) => (
        <polygon
          key={ring}
          points={outline(
            shape,
            axes.map(() => ring),
          )}
          className="fill-none stroke-border"
        />
      ))}
      {axes.map((axis, index) => {
        const end = pointAt(shape, index, count, 100)
        return (
          /* By place: two short names may read alike. */
          <g key={index}>
            <line
              x1={shape.centre.x}
              y1={shape.centre.y}
              x2={end.x}
              y2={end.y}
              className="stroke-border"
            />
            <AxisName shape={shape} index={index} count={count}>
              {axis}
            </AxisName>
          </g>
        )
      })}
      {series.map((values, order) => {
        const style = seriesStyle[order]
        if (!values || !style) return null
        const known = values.filter((value) => value !== null)
        const closed = known.length === values.length
        const strokeWidth = shape.dense ? 2 : 3
        const dash = order === 0 ? undefined : shape.dense ? '5 4' : '7 5'
        return (
          <g key={style.line} className="pointer-events-none">
            {closed ? (
              <polygon
                points={outline(shape, known)}
                strokeWidth={strokeWidth}
                strokeDasharray={dash}
                fillOpacity={0.15}
                className={cn(style.line, style.area)}
              />
            ) : (
              knownRuns(values).map((run) =>
                run.length < 2 ? null : (
                  <polyline
                    key={run[0]}
                    points={pointsText(
                      run.map((index) => pointAt(shape, index, count, values[index] ?? 0)),
                    )}
                    strokeWidth={strokeWidth}
                    strokeDasharray={dash}
                    className={cn('fill-none', style.line)}
                  />
                ),
              )
            )}
            {values.map((value, index) => {
              if (value === null) return null
              const { x, y } = pointAt(shape, index, count, value)
              return (
                <circle
                  key={index}
                  cx={x}
                  cy={y}
                  r={shape.dense ? 2.5 : 3.5}
                  className={style.area}
                />
              )
            })}
          </g>
        )
      })}
      {shown.length === 0
        ? null
        : axes.map((axis, index) => (
            /* Over everything, see-through: the slice lights up while pointed at. */
            <Tooltip
              key={index}
              side="top"
              card={
                <AxisCard
                  kicker={kickers?.[index]}
                  title={titles[index] ?? axis}
                  names={shown.map((each) => each.name)}
                  values={shown.map((each) => each.values[index] ?? null)}
                />
              }
            >
              <polygon
                points={wedge(shape, index, count)}
                data-testid={`compare-radar-axis-${index}`}
                className="fill-text opacity-0 hover:opacity-5"
              />
            </Tooltip>
          ))}
    </svg>
  )
}
