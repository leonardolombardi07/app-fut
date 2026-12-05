import { useState } from 'react'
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

/** Each size's side in CSS pixels, for the picture's `width` and `height`. */
const pixels = { sm: 24, base: 32, lg: 48 } as const satisfies Record<keyof typeof sizes, number>

/**
 * What stands for a team without a picture: the first letters of its first
 * two words ("Real Madrid", RM), or the first two letters of a one-word name
 * ("Azul", AZ).
 */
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

/** A word's letters and digits, one per character as people see it. */
function letters(word: string): string[] {
  return Array.from(graphemes.segment(word), (part) => part.segment).filter((char) =>
    /\p{L}|\p{N}/u.test(char),
  )
}

/**
 * The colour classes of a team, for larger surfaces such as a score button.
 * Only paints inside a `TeamPaint`.
 */
export const teamSurface = surface

/**
 * A team's picture over the shirt it wears with its abbreviation inside, so
 * team identity never relies on colour alone. Only the first colour shows:
 * the others are alternative shirts, never worn with it. Decorative: the team
 * name is always next to it.
 */
export function TeamBadge({
  colours,
  name,
  picture,
  size = 'base',
  className,
}: {
  /** The team's shirt colours, the one worn first. Absent: none of its own. */
  colours?: readonly string[] | undefined
  /** Team name; its abbreviation is shown when there is no picture. */
  name: string
  /** Where the team's own picture is read from. */
  picture?: string | undefined
  size?: keyof typeof sizes
  className?: string
}) {
  /* Which address has loaded, and which failed, so a new picture is tried again. */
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
        {/* Under the picture until it arrives, so the badge is never blank and nothing moves. */}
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
            /* A picture that loaded or failed before the page came alive fires no event: look on mount. */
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
