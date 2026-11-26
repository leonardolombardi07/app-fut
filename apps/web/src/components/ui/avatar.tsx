import { cn } from '@/lib/cn'

const sizes = {
  sm: 'size-8 text-xs',
  base: 'size-10 text-sm',
  lg: 'size-16 text-xl',
} as const

/**
 * Generated avatar: initials on a neutral surface. Decorative, because the name
 * is always shown next to it; there are no photos (and never of minors).
 */
export function Avatar({
  initials,
  size = 'base',
  shape = 'round',
  className,
}: {
  initials: string
  size?: keyof typeof sizes
  /** `square` on cards, where it lines up with their corners. */
  shape?: 'round' | 'square'
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center border border-border bg-surface-muted font-semibold text-text',
        shape === 'round' ? 'rounded-full' : 'rounded-lg',
        sizes[size],
        className,
      )}
    >
      {initials}
    </span>
  )
}
