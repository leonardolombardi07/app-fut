import { readableOn } from '@repo/design-tokens'
import { type Group, type GroupIcon } from '@repo/domain'
import {
  Anchor,
  Beer,
  Bird,
  Crown,
  Flag,
  Flame,
  Gem,
  Goal,
  Leaf,
  Moon,
  Mountain,
  Rocket,
  Shield,
  Star,
  Sun,
  Swords,
  Trophy,
  Volleyball,
  Waves,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { groupPicture } from '@/lib/data'

/** How each of the domain's group icons is drawn. */
export const groupIcons: Record<GroupIcon, LucideIcon> = {
  shield: Shield,
  trophy: Trophy,
  star: Star,
  crown: Crown,
  flame: Flame,
  bolt: Zap,
  ball: Volleyball,
  goal: Goal,
  flag: Flag,
  swords: Swords,
  rocket: Rocket,
  gem: Gem,
  sun: Sun,
  moon: Moon,
  mountain: Mountain,
  waves: Waves,
  leaf: Leaf,
  anchor: Anchor,
  bird: Bird,
  beer: Beer,
}

/** What a header or a list needs to show a group as itself. */
export type GroupLook = Pick<Group, 'name' | 'icon' | 'colour' | 'avatar'>

function paintOf(colour: string): CSSProperties {
  return Object.fromEntries([
    ['--group-colour', colour],
    ['--on-group-colour', readableOn(colour)],
  ])
}

/**
 * Gives what is inside the group's colour, through the `group-paint` tokens.
 * Without a colour it renders the element plain, so the theme shows through.
 */
export function GroupPaint({
  colour,
  className,
  children,
}: {
  colour: Group['colour']
  className?: string
  children: ReactNode
}) {
  /* A span, so it may sit inside a button. */
  if (colour === undefined) return <span className={cn('block', className)}>{children}</span>
  return (
    <span
      data-group-painted=""
      className={cn('group-paint block bg-surface', className)}
      /* The one inline style: a picked colour is data, not a token, and arrives as custom properties. */
      // eslint-disable-next-line no-restricted-syntax
      style={paintOf(colour)}
    >
      {children}
    </span>
  )
}

const sizes = {
  sm: { box: 'size-8 rounded-lg text-sm', icon: 'size-4', pixels: 32 },
  base: { box: 'size-10 rounded-xl text-lg md:size-11', icon: 'size-5 md:size-6', pixels: 44 },
} as const

/**
 * The group's picture, else its icon, else its initial, in a tile. Decorative:
 * the group's name is always next to it. The tile carries the group's colour,
 * in a list and in a screen's header alike: the header itself is the same in
 * every group. `onHeader` is for the one header still painted in the colour.
 * The picture lies over the icon and fades in, so the tile has its size and
 * something in it from the start; one that fails to load leaves the icon.
 */
export function GroupMark({
  group,
  size = 'base',
  onHeader = false,
  className,
}: {
  group: GroupLook
  size?: keyof typeof sizes
  /** Sits on a header already in the group's colour. */
  onHeader?: boolean
  className?: string
}) {
  const Icon = group.icon === undefined ? undefined : groupIcons[group.icon]
  const src = groupPicture(group)
  const [loaded, setLoaded] = useState<string>()
  const [broken, setBroken] = useState<string>()
  const picture = src !== undefined && src !== broken ? src : undefined
  const tile = (
    <span
      aria-hidden="true"
      data-testid="group-mark"
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden border font-display uppercase',
        'border-border text-text',
        onHeader || group.colour === undefined ? 'bg-surface-muted' : 'bg-surface',
        sizes[size].box,
        className,
      )}
    >
      {Icon === undefined ? group.name.charAt(0) : <Icon className={sizes[size].icon} />}
      {picture === undefined ? null : (
        <img
          src={picture}
          alt=""
          width={sizes[size].pixels}
          height={sizes[size].pixels}
          loading="lazy"
          decoding="async"
          draggable={false}
          data-testid="group-mark-picture"
          className={cn(
            'absolute inset-0 size-full object-cover transition-opacity duration-200 motion-reduce:transition-none',
            loaded === picture ? 'opacity-100' : 'opacity-0',
          )}
          /* A picture that loaded or failed before the page came alive fires no event: look on mount. */
          ref={(element) => {
            if (element?.complete !== true) return
            if (element.naturalWidth === 0) setBroken(picture)
            else if (loaded !== picture) setLoaded(picture)
          }}
          onLoad={() => {
            setLoaded(picture)
          }}
          onError={() => {
            setBroken(picture)
          }}
        />
      )}
    </span>
  )
  return group.colour === undefined ? (
    tile
  ) : (
    <GroupPaint colour={group.colour} className="contents">
      {tile}
    </GroupPaint>
  )
}
