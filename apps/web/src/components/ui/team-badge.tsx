import { useState } from 'react'
import { cn } from '@/lib/cn'
import { TeamPaint } from './team-paint'

const surface = 'bg-surface-muted text-text painted:bg-team painted:text-on-team'

const sizes = {
  sm: 'size-6 text-xs',
  base: 'size-8 text-sm',
  lg: 'size-12 text-xl',
} as const

const pixels = { sm: 24, base: 32, lg: 48 } as const satisfies Record<keyof typeof sizes, number>

/** "Real Madrid" is RM, "Azul" is AZ. */
export function teamAbbreviation(name: string): string {
  const words = name
    .trim()
    .split(/\s+/u)
    .map((word) => letters(word))
    .filter((word) => word.length > 0)
  const [first = [], second] = words
  function pickFrom(next: string[] | undefined) {
    if (next === undefined) return first.slice(0, 2)
    /* "Time 12" is T12, never T1: a number is kept whole. */
    return next.every((char) => /\p{N}/u.test(char))
      ? [first[0], ...next.slice(0, 2)]
      : [first[0], next[0]]
  }
  const picked = pickFrom(second)
  return picked.join('').toLocaleUpperCase('pt-BR')
}

const graphemes = new Intl.Segmenter('pt-BR', { granularity: 'grapheme' })

/** One per character as people see it. */
function letters(word: string): string[] {
  return Array.from(graphemes.segment(word), (part) => part.segment).filter((char) =>
    /\p{L}|\p{N}/u.test(char),
  )
}

/** Only paints inside a `TeamPaint`. */
export const teamSurface = surface

/**
 * The abbreviation is inside, so team identity never relies on colour alone.
 * Decorative: the team name is always next to it.
 */
export function TeamBadge({
  colours,
  name,
  picture,
  size = 'base',
  className,
}: {
  /** The one worn first. */
  colours?: readonly string[] | undefined
  name: string
  picture?: string | undefined
  size?: keyof typeof sizes
  className?: string
}) {
  /* Which failed, so a new picture is tried again. */
  const [loaded, setLoaded] = useState<string>()
  const [broken, setBroken] = useState<string>()
  const shown = picture !== undefined && picture !== broken ? picture : undefined
  return (
    <TeamPaint colours={colours}>
      <span
        aria-hidden="true"
        className={cn(
          'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-border font-black tracking-tighter uppercase',
          surface,
          sizes[size],
          className,
        )}
      >
        {shown !== undefined && loaded === shown ? null : teamAbbreviation(name)}
        {shown === undefined ? null : (
          <img
            src={shown}
            alt=""
            width={pixels[size]}
            height={pixels[size]}
            loading="lazy"
            decoding="async"
            draggable={false}
            className={cn(
              'absolute inset-0 size-full object-cover transition-opacity duration-200 motion-reduce:transition-none',
              loaded === shown ? 'opacity-100' : 'opacity-0',
            )}
            /* Loaded or failed before hydration, a picture fires no event: look on mount. */
            ref={(element) => {
              if (element?.complete !== true) return
              if (element.naturalWidth === 0) setBroken(shown)
              else if (loaded !== shown) setLoaded(shown)
            }}
            onLoad={() => {
              setLoaded(shown)
            }}
            onError={() => {
              setBroken(shown)
            }}
          />
        )}
      </span>
    </TeamPaint>
  )
}
