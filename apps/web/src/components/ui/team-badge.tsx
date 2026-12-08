import { useState } from 'react'
import { cn } from '@/lib/cn'
import { ImageZoom, type ImageZoomLabels } from './image-zoom'
import { TeamPaint } from './team-paint'

const surface = 'bg-surface-muted text-text painted:bg-team painted:text-on-team'

const sizes = {
  sm: 'size-6 text-xs',
  base: 'size-8 text-sm',
  lg: 'size-12 text-xl',
} as const

const pixels = { sm: 24, base: 32, lg: 48 } as const satisfies Record<keyof typeof sizes, number>

/** A zoomable badge's touch target reaches past its edge to 44px (the inset counts from inside the border). */
const hitAreas = {
  sm: 'before:absolute before:-inset-2.5 before:rounded-lg',
  base: 'before:absolute before:-inset-1.5 before:rounded-lg',
  lg: '',
} as const satisfies Record<keyof typeof sizes, string>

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
 * Decorative, because the team name is always next to it, unless its picture
 * can be opened enlarged.
 */
export function TeamBadge({
  colours,
  name,
  picture,
  size = 'base',
  zoom,
  testId,
  className,
}: {
  /** The one worn first. */
  colours?: readonly string[] | undefined
  name: string
  picture?: string | undefined
  size?: keyof typeof sizes
  /** Only where the badge is not inside another control (a row link, a button, a draggable card). */
  zoom?: ImageZoomLabels | undefined
  testId?: string | undefined
  className?: string
}) {
  /* Which failed, so a new picture is tried again. */
  const [loaded, setLoaded] = useState<string>()
  const [broken, setBroken] = useState<string>()
  const shown = picture !== undefined && picture !== broken ? picture : undefined
  const zoomable = shown !== undefined && zoom !== undefined
  const box = cn(
    'relative inline-flex shrink-0 items-center justify-center rounded-md border border-border font-black tracking-tighter uppercase',
    surface,
    sizes[size],
    /* Not clipped, so the touch target can reach past the edge; the picture rounds itself. */
    zoomable ? ['overflow-visible', hitAreas[size]] : 'overflow-hidden',
    className,
  )
  const inside = (
    <>
      {/* An element, so the zoom can hide it while the picture is out. */}
      {shown !== undefined && loaded === shown ? null : (
        <span aria-hidden="true">{teamAbbreviation(name)}</span>
      )}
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
            zoomable && 'rounded-inherit',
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
    </>
  )
  return (
    <TeamPaint colours={colours}>
      {zoomable ? (
        <ImageZoom src={shown} labels={zoom} testId={testId}>
          <button type="button" className={box}>
            {inside}
          </button>
        </ImageZoom>
      ) : (
        <span aria-hidden="true" data-testid={testId} className={box}>
          {inside}
        </span>
      )}
    </TeamPaint>
  )
}
