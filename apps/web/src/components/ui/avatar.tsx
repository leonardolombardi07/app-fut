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

/** Each size's side in CSS pixels, for the picture's `width`, `height` and `sizes`. */
const pixels = {
  sm: 32,
  base: 40,
  lg: 64,
  xl: 112,
} as const satisfies Record<keyof typeof sizes, number>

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
 * Photos already shown on this page. A list that draws its rows as they come
 * into view mounts the same avatar again and again: a photo seen once is in
 * the browser's cache and shows at once, without fading in from the initials.
 */
const seen = new Set<string>()

/**
 * A person's or a group's mark: their photo when there is one, else initials on
 * a neutral surface. Decorative, because the name is always shown next to it,
 * unless it can be zoomed. A photo is always the same square, so it is never
 * stretched; one that fails to load falls back to the initials.
 *
 * The initials are drawn first and the photo over them, so the avatar has its
 * size and something in it from the start: nothing moves when the photo
 * arrives, and it fades in rather than popping. Photos load lazily unless
 * `priority` says the avatar is the page's hero.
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
  /** The photo's address, at its full size (what zooming shows). Absent, or broken: the initials. */
  src?: string | undefined
  /**
   * Smaller copies of the same photo as `width`-descriptors (`url 64w, ...`):
   * the browser fetches the one this avatar's size needs on this screen.
   */
  srcSet?: string | undefined
  size?: keyof typeof sizes
  /** `square` on cards, where it lines up with their corners. */
  shape?: 'round' | 'square'
  /**
   * `lazy` (most avatars: in lists, often below the fold); `eager` for one
   * always on screen when the page opens; `high` for the page's hero picture,
   * which is also fetched before other images.
   */
  priority?: 'lazy' | 'eager' | 'high'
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
  /* Which address has loaded here; one seen before on the page counts at once. */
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
    /*
     * A zoomable photo does not clip, so its touch target can reach past its
     * edge; the picture takes the corners itself instead.
     */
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
        /* A picture that loaded or failed before the page came alive fires no event: look on mount. */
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
  /* Under the photo until this one has loaded, and in its place when there is none. */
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
