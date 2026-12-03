import { cn } from '@/lib/cn'
import { TeamPaint } from './team-paint'

/*
 * A team's colours win over the plain surface (see TeamPaint): a team with no
 * colours of its own is shown on the page's own surface, with a border.
 */
const surface = 'bg-surface-muted text-text painted:bg-team painted:text-on-team'

const sizes = {
  sm: 'size-6 text-xs',
  base: 'size-8 text-sm',
  lg: 'size-12 text-xl',
} as const

/**
 * The colour classes of a team, for larger surfaces such as a score button.
 * Only paints inside a `TeamPaint`.
 */
export const teamSurface = surface

/**
 * The shirt a team wears, with its initial inside, so team identity never
 * relies on colour alone. Only the first colour shows: the others are
 * alternative shirts, never worn with it. Decorative: the team name is always
 * next to it.
 */
export function TeamBadge({
  colours,
  name,
  size = 'base',
  className,
}: {
  /** The team's shirt colours, the one worn first. Absent: none of its own. */
  colours?: readonly string[] | undefined
  /** Team name; its first letter is shown. */
  name: string
  size?: keyof typeof sizes
  className?: string
}) {
  return (
    <TeamPaint colours={colours}>
      <span
        aria-hidden="true"
        className={cn(
          'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-border font-black uppercase',
          surface,
          sizes[size],
          className,
        )}
      >
        {name.charAt(0)}
      </span>
    </TeamPaint>
  )
}
