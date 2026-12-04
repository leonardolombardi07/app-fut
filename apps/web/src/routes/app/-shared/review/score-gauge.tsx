import { scoreBand, type ScoreBand } from '@repo/domain'
import { cn } from '@/lib/cn'

/* Base register: the state's own tokens, never volt. Words always go with the colour. */
export const bandText: Record<ScoreBand, string> = {
  low: 'text-danger',
  fair: 'text-warning',
  good: 'text-positive',
}

const radius = 15.5
const circumference = 2 * Math.PI * radius

/**
 * A logging score as a ring filled to its value, red through yellow to
 * green, with the number in its middle. Decorative: whoever draws it says the
 * score in words beside it or in the control's name.
 */
export function ScoreGauge({
  score,
  size = 'sm',
}: {
  /** `null`: nothing to judge yet, an empty ring. */
  score: number | null
  size?: 'sm' | 'lg'
}) {
  const band = score === null ? undefined : scoreBand(score)
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center',
        size === 'sm' ? 'size-8' : 'size-16',
        band === undefined ? 'text-text-muted' : bandText[band],
      )}
    >
      <svg viewBox="0 0 36 36" className="absolute inset-0 size-full -rotate-90">
        <circle cx="18" cy="18" r={radius} fill="none" strokeWidth="3" className="stroke-border" />
        {score === null ? null : (
          <circle
            cx="18"
            cy="18"
            r={radius}
            fill="none"
            strokeWidth="3"
            strokeLinecap="round"
            stroke="currentColor"
            strokeDasharray={`${String((score / 100) * circumference)} ${String(circumference)}`}
          />
        )}
      </svg>
      <span
        className={cn(
          'relative font-semibold text-text tabular-nums',
          size === 'sm' ? 'text-xs' : 'text-xl',
        )}
      >
        {score ?? ''}
      </span>
    </span>
  )
}
