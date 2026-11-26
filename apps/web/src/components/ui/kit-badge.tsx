import { type KitName } from '@repo/design-tokens'
import { cn } from '@/lib/cn'
import { TeamPaint } from './team-paint'

/* A colour picked for the team wins over the kit's (see TeamPaint). */
const painted = 'painted:bg-team painted:text-on-team'

/* Full class names, so Tailwind can see them. */
const kits: Record<KitName, string> = {
  blue: 'bg-kit-blue text-on-kit-blue',
  orange: 'bg-kit-orange text-on-kit-orange',
  green: 'bg-kit-green text-on-kit-green',
  yellow: 'bg-kit-yellow text-on-kit-yellow',
  white: 'bg-kit-white text-on-kit-white',
  black: 'bg-kit-black text-on-kit-black',
  red: 'bg-kit-red text-on-kit-red',
  purple: 'bg-kit-purple text-on-kit-purple',
}

const sizes = {
  sm: 'size-6 text-xs',
  base: 'size-8 text-sm',
  lg: 'size-12 text-xl',
} as const

/** The colour classes of a kit, for larger surfaces such as a score button. */
export function kitClass(kit: KitName): string {
  return `${kits[kit]} ${painted}`
}

/**
 * A team's kit colour with its initial inside, so team identity never relies
 * on colour alone. Decorative: the team name is always next to it.
 */
export function KitBadge({
  kit,
  colour,
  name,
  size = 'base',
  className,
}: {
  kit: KitName
  /** A colour picked for the team, over the kit's. */
  colour?: string | undefined
  /** Team name; its first letter is shown. */
  name: string
  size?: keyof typeof sizes
  className?: string
}) {
  return (
    <TeamPaint colour={colour}>
      <span
        aria-hidden="true"
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-md border border-border font-black uppercase',
          kitClass(kit),
          sizes[size],
          className,
        )}
      >
        {name.charAt(0)}
      </span>
    </TeamPaint>
  )
}
