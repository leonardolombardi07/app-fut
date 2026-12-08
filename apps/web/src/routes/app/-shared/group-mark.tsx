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
import { useIntl } from 'react-intl'
import { ImageZoom } from '@/components/ui/image-zoom'
import { cn } from '@/lib/cn'
import { groupPicture } from '@/lib/data'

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
      /* Inline: a picked colour is data, not a token, and arrives as custom properties. */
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

/** A zoomable mark's touch target reaches past its edge to 44px (the inset counts from inside the border). */
const hitAreas = {
  sm: 'before:absolute before:-inset-1.5 before:rounded-xl',
  base: 'before:absolute before:-inset-0.5 before:rounded-xl md:before:hidden',
} as const satisfies Record<keyof typeof sizes, string>

/**
 * Decorative, because the group's name is always next to it, unless its
 * picture can be opened enlarged. The picture lies over the icon and fades in,
 * so the tile has something in it from the start; one that fails to load
 * leaves the icon.
 */
export function GroupMark({
  group,
  size = 'base',
  onHeader = false,
  zoomable = true,
  className,
}: {
  group: GroupLook
  size?: keyof typeof sizes
  /** The muted ground even when the group has a colour (the championship hub's header). */
  onHeader?: boolean
  /**
   * Off only where pressing the mark already does something (inside a link, a
   * button, a menu trigger, a card that is one tap target): a button of its
   * own would be invalid nesting and would steal that press.
   */
  zoomable?: boolean
  className?: string
}) {
  const intl = useIntl()
  const Icon = group.icon === undefined ? undefined : groupIcons[group.icon]
  const src = groupPicture(group)
  const [loaded, setLoaded] = useState<string>()
  const [broken, setBroken] = useState<string>()
  const picture = src !== undefined && src !== broken ? src : undefined
  const zooms = zoomable && picture !== undefined
  const box = cn(
    'relative inline-flex shrink-0 items-center justify-center border font-display uppercase',
    'border-border text-text',
    onHeader || group.colour === undefined ? 'bg-surface-muted' : 'bg-surface',
    sizes[size].box,
    /* Not clipped, so the touch target can reach past the edge; the picture rounds itself. */
    zooms ? ['overflow-visible', hitAreas[size]] : 'overflow-hidden',
    className,
  )
  const inside = (
    <>
      {/* An element, so the zoom can hide it while the picture is out. */}
      {Icon === undefined ? (
        <span aria-hidden="true">{group.name.charAt(0)}</span>
      ) : (
        <Icon aria-hidden="true" className={sizes[size].icon} />
      )}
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
            zooms && 'rounded-inherit',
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
    </>
  )
  const tile = zooms ? (
    <ImageZoom
      src={picture}
      labels={{
        open: intl.formatMessage({ id: 'picture.zoom.open' }, { name: group.name }),
        title: intl.formatMessage({ id: 'picture.zoom.title' }, { name: group.name }),
        close: intl.formatMessage({ id: 'common.close' }),
      }}
      testId="group-mark"
    >
      <button type="button" className={box}>
        {inside}
      </button>
    </ImageZoom>
  ) : (
    <span aria-hidden="true" data-testid="group-mark" className={box}>
      {inside}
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
