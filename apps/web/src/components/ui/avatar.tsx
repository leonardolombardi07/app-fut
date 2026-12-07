import { useState } from 'react'
import { cn } from '@/lib/cn'
import { ImageZoom, type ImageZoomLabels } from './image-zoom'

const sizes = {
  sm: 'size-8 text-xs',
  base: 'size-10 text-sm',
  lg: 'size-16 text-xl',
  xl: 'size-28 text-4xl',
} as const

const pixels = {
  sm: 32,
  base: 40,
  lg: 64,
  xl: 112,
} as const satisfies Record<keyof typeof sizes, number>

/** A zoomable avatar's touch target reaches past its edge to 44px (the inset counts from inside the border). */
const hitAreas = {
  sm: 'before:absolute before:-inset-2 before:rounded-full',
  base: 'before:absolute before:-inset-1 before:rounded-full',
  lg: '',
  xl: '',
} as const satisfies Record<keyof typeof sizes, string>

/**
 * A virtualized list mounts the same avatar again and again: a photo seen once
 * is in the browser's cache and shows at once, without fading in.
 */
const seen = new Set<string>()

/**
 * Decorative, because the name is always shown next to it, unless it can be
 * zoomed. The initials are drawn first and the photo over them, so nothing
 * moves when the photo arrives.
 */
export function Avatar({
  initials,
  src,
  srcSet,
  size = 'base',
  shape = 'round',
  priority = 'lazy',
  zoom,
  testId,
  className,
}: {
  initials: string
  /** Full size: what zooming shows. */
  src?: string | undefined
  /** `width`-descriptors (`url 64w, ...`). */
  srcSet?: string | undefined
  size?: keyof typeof sizes
  shape?: 'round' | 'square'
  /** `eager` for one on screen when the page opens; `high` for the page's hero picture. */
  priority?: 'lazy' | 'eager' | 'high'
  /** Only where the avatar is not inside another control (a row link, a draggable card). */
  zoom?: ImageZoomLabels | undefined
  testId?: string
  className?: string
}) {
  /* Which address failed, so a new photo is tried again. */
  const [broken, setBroken] = useState<string>()
  const [loaded, setLoaded] = useState<string>()
  const photo = src !== undefined && src !== broken ? src : undefined
  const shown = photo !== undefined && (loaded === photo || seen.has(photo))
  const zoomable = photo !== undefined && zoom !== undefined
  const side = pixels[size]

  function onLoaded(address: string) {
    seen.add(address)
    setLoaded(address)
  }

  const frame = cn(
    'relative inline-flex shrink-0 items-center justify-center overflow-hidden border border-border bg-surface-muted font-semibold text-text',
    shape === 'round' ? 'rounded-full' : 'rounded-lg',
    sizes[size],
    /* Not clipped, so the touch target can reach past the edge; the picture rounds itself. */
    zoomable && ['overflow-visible', hitAreas[size]],
    className,
  )
  const picture =
    photo === undefined ? null : (
      <img
        src={photo}
        srcSet={srcSet}
        sizes={srcSet === undefined ? undefined : `${String(side)}px`}
        width={side}
        height={side}
        alt=""
        loading={priority === 'lazy' ? 'lazy' : 'eager'}
        fetchPriority={priority === 'high' ? 'high' : undefined}
        decoding={shown ? 'sync' : 'async'}
        draggable={false}
        className={cn(
          'absolute inset-0 size-full object-cover',
          zoomable && 'rounded-inherit',
          /* A photo seen before mounts opaque, so only one arriving fades in. */
          shown ? 'opacity-100' : 'opacity-0',
          'transition-opacity duration-200 motion-reduce:transition-none',
        )}
        /* Loaded or failed before hydration, a picture fires no event: look on mount. */
        ref={(element) => {
          if (element?.complete !== true) return
          if (element.naturalWidth === 0) setBroken(photo)
          else if (loaded !== photo) onLoaded(photo)
        }}
        onLoad={() => {
          onLoaded(photo)
        }}
        onError={() => {
          setBroken(photo)
        }}
      />
    )
  const letters =
    photo !== undefined && loaded === photo ? null : <span aria-hidden="true">{initials}</span>
  if (zoomable) {
    return (
      <ImageZoom src={photo} labels={zoom} testId={testId}>
        <button type="button" className={frame}>
          {letters}
          {picture}
        </button>
      </ImageZoom>
    )
  }
  return (
    <span aria-hidden="true" data-testid={testId} className={frame}>
      {letters}
      {picture}
    </span>
  )
}
