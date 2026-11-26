import { type KitName } from '@repo/design-tokens'
import { cn } from '@/lib/cn'
import { TeamPaint } from './team-paint'

/* Colours picked for the team win over the kit's (see TeamPaint). */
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

/* Full class names, so Tailwind can see them: the colours after the primary. */
const bands = ['bg-team-2', 'bg-team-3'] as const

/** The colour classes of a kit, for larger surfaces such as a score button. */
export function kitClass(kit: KitName): string {
  return `${kits[kit]} ${painted}`
}

/**
 * A team's colours with its initial inside, so team identity never relies on
 * colour alone. The initial sits on the primary only, so it keeps its
 * contrast; secondary and tertiary run as a band along the bottom, like
 * shorts under a shirt, that the letter never touches. Decorative: the team
 * name is always next to it.
 */
export function KitBadge({
  kit,
  colours,
  name,
  size = 'base',
  className,
}: {
  kit: KitName
  /** Colours picked for the team, primary first, over the kit's. */
  colours?: readonly string[] | undefined
  /** Team name; its first letter is shown. */
  name: string
  size?: keyof typeof sizes
  className?: string
}) {
  const rest = bands.slice(0, Math.max(0, (colours?.length ?? 0) - 1))
  return (
    <TeamPaint colours={colours}>
      <span
        aria-hidden="true"
        className={cn(
          'inline-flex shrink-0 flex-col overflow-hidden rounded-md border border-border font-black uppercase',
          kitClass(kit),
          sizes[size],
          className,
        )}
      >
        <span className="flex min-h-0 flex-1 items-center justify-center">{name.charAt(0)}</span>
        {rest.length > 0 ? (
          <span className="flex h-1/4 shrink-0 border-t border-on-team/40">
            {rest.map((band) => (
              <span key={band} className={cn('flex-1', band)} />
            ))}
          </span>
        ) : null}
      </span>
    </TeamPaint>
  )
}
