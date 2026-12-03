/**
 * A trend drawn as a thin line over the period, oldest on the left. It only
 * decorates a tile whose number is in words; unknown days are skipped.
 */
export function Sparkline({ values }: { values: readonly (number | null)[] }) {
  const known = values.flatMap((value, index) => (value === null ? [] : [{ value, index }]))
  if (known.length < 2) return null
  const max = Math.max(...known.map((point) => point.value), 1)
  const width = 100
  const height = 32
  const last = Math.max(values.length - 1, 1)
  const points = known.map(
    ({ value, index }) =>
      [(index / last) * width, height - 2 - (value / max) * (height - 4)] as const,
  )
  const line = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const first = points[0]
  const end = points.at(-1)
  if (!first || !end) return null
  const area = `${first[0].toFixed(1)},${String(height)} ${line} ${end[0].toFixed(1)},${String(height)}`
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${String(width)} ${String(height)}`}
      preserveAspectRatio="none"
      className="h-8 w-full"
    >
      <polygon points={area} fillOpacity={0.12} className="fill-action" />
      <polyline
        points={line}
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        className="fill-none stroke-action"
      />
    </svg>
  )
}
