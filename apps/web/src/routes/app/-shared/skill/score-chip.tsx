import { type Rating, type SkillScore } from '@repo/domain'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { space } from '@/lib/punctuation'

/** The number to show for a rating: `null` when nothing is known about the player. */
export function shownScore(rating: Rating | undefined): SkillScore | null {
  return rating === undefined || rating.provisional ? null : rating.value
}

const sizes = {
  sm: 'min-w-8 px-1 text-sm',
  base: 'min-w-10 px-1.5 py-0.5 text-lg',
} as const

/**
 * A 0 to 100 score in a box. Base register: no colour scale, the number is the
 * information, and it never depends on telling green from red.
 */
export function ScoreChip({
  value,
  size = 'base',
  className,
}: {
  value: SkillScore | null
  size?: keyof typeof sizes
  className?: string | undefined
}) {
  const intl = useIntl()
  const format = useFormat()
  return (
    <span
      className={cn(
        'inline-flex shrink-0 justify-center rounded-md font-semibold tabular-nums',
        value === null ? 'border border-dashed border-border' : 'bg-action text-on-action',
        sizes[size],
        className,
      )}
    >
      <span className="sr-only">
        {value === null
          ? intl.formatMessage({ id: 'skill.unknown' })
          : intl.formatMessage({ id: 'skill.score' })}
        {space}
      </span>
      <span aria-hidden={value === null || undefined}>{format.score(value)}</span>
    </span>
  )
}
