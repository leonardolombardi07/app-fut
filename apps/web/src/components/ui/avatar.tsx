import { useState } from 'react'
import { cn } from '@/lib/cn'
import { ImageZoom, type ImageZoomLabels } from './image-zoom'

const sizes = {
  sm: 'size-8 text-xs',
  base: 'size-10 text-sm',
  lg: 'size-16 text-xl',
  /** Where the picture itself is the subject, e.g. while choosing it. */
  xl: 'size-28 text-4xl',
} as const

/**
 * How far a zoomable avatar's touch target reaches past its edge, so it is at
 * least 44px on a phone (the inset counts from inside the border). Invisible: the avatar looks the same size.
 */
const hitAreas = {
  sm: 'before:absolute before:-inset-2 before:rounded-full',
  base: 'before:absolute before:-inset-1 before:rounded-full',
  lg: '',
  xl: '',
} as const satisfies Record<keyof typeof sizes, string>

/**
 * A person's or a group's mark: their photo when there is one, else initials on
 * a neutral surface. Decorative, because the name is always shown next to it,
 * unless it can be zoomed. A photo is always the same square, so it is never
 * stretched; one that fails to load falls back to the initials.
 */
export function Avatar({
  initials,
  src,
  size = 'base',
  shape = 'round',
  zoom,
  testId,
  className,
}: {
  initials: string
  /** The photo's address. Absent, or broken: the initials. */
  src?: string | undefined
  size?: keyof typeof sizes
  /** `square` on cards, where it lines up with their corners. */
  shape?: 'round' | 'square'
  /**
   * Makes a photo a button that shows it full screen. Only where the avatar is
   * not inside another control (a row link, a draggable card), and only a
   * photo: initials are never zoomable.
   */
  zoom?: ImageZoomLabels | undefined
  testId?: string
  className?: string
}) {
  /* Which address failed, so a new photo is tried again. */
  const [broken, setBroken] = useState<string>()
  const photo = src !== undefined && src !== broken ? src : undefined
  const zoomable = photo !== undefined && zoom !== undefined
  const frame = cn(
    'inline-flex shrink-0 items-center justify-center overflow-hidden border border-border bg-surface-muted font-semibold text-text',
    shape === 'round' ? 'rounded-full' : 'rounded-lg',
    sizes[size],
    /*
     * A zoomable photo does not clip, so its touch target can reach past its
     * edge; the picture takes the corners itself instead.
     */
    zoomable && ['relative overflow-visible', hitAreas[size]],
    className,
  )
  const picture =
    photo === undefined ? null : (
      <img
        src={photo}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        className={cn('size-full object-cover', zoomable && 'rounded-inherit')}
        /* A picture that failed before the page came alive fires no error event: look on mount. */
        ref={(element) => {
          if (element?.complete === true && element.naturalWidth === 0) setBroken(photo)
        }}
        onError={() => {
          setBroken(photo)
        }}
      />
    )
  if (zoomable) {
    return (
      <ImageZoom src={photo} labels={zoom} testId={testId}>
        <button type="button" className={frame}>
          {picture}
        </button>
      </ImageZoom>
    )
  }
  return (
    <span aria-hidden="true" data-testid={testId} className={frame}>
      {picture ?? initials}
    </span>
  )
}
