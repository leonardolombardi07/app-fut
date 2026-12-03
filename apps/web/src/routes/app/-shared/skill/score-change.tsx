import { type OverallChange } from '@repo/domain'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'

const sizes = {
  sm: { box: 'gap-0.5 text-xs', icon: 'size-3.5' },
  base: { box: 'gap-0.5 text-sm', icon: 'size-4' },
} as const

/**
 * How the overall moved the last time the organizers changed it: an arrow and
 * the points. The direction is in the arrow and in the words read out, so the
 * colour only repeats it. Nothing when it has not moved.
 */
export function ScoreChange({
  change,
  size = 'base',
  className,
}: {
  /** The overall's last change, or any number's move from one snapshot to the next. */
  change: Pick<OverallChange, 'from' | 'delta'> | undefined
  size?: keyof typeof sizes
  className?: string | undefined
}) {
  const intl = useIntl()
  const format = useFormat()
  if (!change || change.delta === 0) return null
  const up = change.delta > 0
  const Arrow = up ? ArrowUpRight : ArrowDownRight
  const points = Math.abs(change.delta)
  const words = intl.formatMessage(
    { id: up ? 'skill.change.up' : 'skill.change.down' },
    { count: points, from: format.score(change.from) },
  )
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center font-semibold tabular-nums',
        up ? 'text-positive' : 'text-danger',
        sizes[size].box,
        className,
      )}
      title={words}
      data-testid="score-change"
      data-delta={change.delta}
    >
      <Arrow aria-hidden="true" className={sizes[size].icon} />
      <span aria-hidden="true">{format.score(points)}</span>
      <span className="sr-only">{words}</span>
    </span>
  )
}
