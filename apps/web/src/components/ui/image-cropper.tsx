import { RotateCcw, RotateCw, ZoomIn, ZoomOut } from 'lucide-react'
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { cn } from '@/lib/cn'
import { IconButton } from './icon-button'

/*
 * Choosing the square to keep from a picture, framed as the circle avatars
 * show it: drag it, pinch or scroll to zoom, turn it a quarter at a time.
 * Everything is drawn on a canvas, so the view is exactly what `cropToBlob`
 * will encode, and no inline style is needed to follow the pointer.
 *
 * The crop is kept in the picture's own pixels, after turning: the centre of
 * the square kept, relative to the picture's centre, and how far it is zoomed
 * in from the largest square that fits. It does not depend on the size of the
 * screen, so a view of any size and the export agree.
 */

/** Quarter turns clockwise. */
export type Turns = 0 | 1 | 2 | 3

export type Crop = {
  /** The kept square's centre, from the turned picture's centre, in its pixels. */
  x: number
  y: number
  /** 1 keeps the largest square that fits; 2 keeps half its side. */
  zoom: number
  turns: Turns
}

/** The largest square, from the middle, upright. */
export const initialCrop: Crop = { x: 0, y: 0, zoom: 1, turns: 0 }

/** A crop is never zoomed past a square this many source pixels wide, nor past `maxZoom`. */
const smallestSide = 128
const maxZoom = 6

/** The part of the view the kept square takes; the rest shows what is left out. */
const keptShare = 0.8

/** The picture's size once turned. */
function turned(image: ImageBitmap, turns: Turns): { width: number; height: number } {
  return turns % 2 === 0
    ? { width: image.width, height: image.height }
    : { width: image.height, height: image.width }
}

/** How far this picture may be zoomed in. */
export function zoomLimit(image: ImageBitmap): number {
  return Math.max(1, Math.min(maxZoom, Math.min(image.width, image.height) / smallestSide))
}

/** The side of the kept square, in source pixels. */
function sideOf(image: ImageBitmap, crop: Crop): number {
  const { width, height } = turned(image, crop.turns)
  return Math.min(width, height) / crop.zoom
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** The crop moved back inside the picture, so the square is always all picture. */
export function bounded(image: ImageBitmap, crop: Crop): Crop {
  const zoom = clamp(crop.zoom, 1, zoomLimit(image))
  const { width, height } = turned(image, crop.turns)
  const side = Math.min(width, height) / zoom
  const roomX = (width - side) / 2
  const roomY = (height - side) / 2
  return { ...crop, zoom, x: clamp(crop.x, -roomX, roomX), y: clamp(crop.y, -roomY, roomY) }
}

/**
 * Zoomed to `zoom`, keeping the source point under `at` (from the view's
 * centre, in source pixels at the old zoom) where it is.
 */
function zoomedAt(
  image: ImageBitmap,
  crop: Crop,
  zoom: number,
  at: { x: number; y: number },
): Crop {
  const next = clamp(zoom, 1, zoomLimit(image))
  const ratio = crop.zoom / next
  return bounded(image, {
    ...crop,
    zoom: next,
    x: crop.x + at.x - at.x * ratio,
    y: crop.y + at.y - at.y * ratio,
  })
}

/** Turned a quarter, keeping the same spot of the picture in the middle. */
export function turnedCrop(image: ImageBitmap, crop: Crop, direction: 1 | -1): Crop {
  const turns = ((crop.turns + direction + 4) % 4) as Turns
  /* Turning the picture clockwise moves a point (x, y) to (-y, x). */
  const x = direction === 1 ? -crop.y : crop.y
  const y = direction === 1 ? crop.x : -crop.x
  return bounded(image, { ...crop, turns, x, y })
}

/** Draw the kept square of `image` into a `size` square whose top left is at `origin`. */
function draw(
  context: CanvasRenderingContext2D,
  image: ImageBitmap,
  crop: Crop,
  size: number,
  origin: number,
): void {
  const scale = size / sideOf(image, crop)
  context.save()
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.translate(origin + size / 2, origin + size / 2)
  context.scale(scale, scale)
  context.translate(-crop.x, -crop.y)
  context.rotate((crop.turns * Math.PI) / 2)
  context.drawImage(image, -image.width / 2, -image.height / 2)
  context.restore()
}

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob(resolve, type, quality)
  })
}

/**
 * The kept square as an image `pixels` wide: WebP, or JPEG where the browser
 * cannot encode WebP (it then silently hands back PNG, which is far bigger).
 */
export async function cropToBlob(
  image: ImageBitmap,
  crop: Crop,
  pixels: number,
): Promise<Blob | undefined> {
  const canvas = document.createElement('canvas')
  canvas.width = pixels
  canvas.height = pixels
  const context = canvas.getContext('2d')
  if (!context) return undefined
  draw(context, image, bounded(image, crop), pixels, 0)
  const webp = await encode(canvas, 'image/webp', 0.86)
  if (webp?.type === 'image/webp') return webp
  return (await encode(canvas, 'image/jpeg', 0.88)) ?? undefined
}

type Labels = {
  /** Names the picture area, e.g. "Photo framing". */
  area: string
  /** How to use it, read with the area and shown under it. */
  hint: string
  zoom: string
  zoomIn: string
  zoomOut: string
  rotateLeft: string
  rotateRight: string
}

type ImageCropperProps = {
  image: ImageBitmap
  crop: Crop
  onCropChange: (crop: Crop) => void
  labels: Labels
  className?: string
  testId?: string
}

/** Keyboard steps: a nudge, or a bigger one with Shift, as a share of the kept side. */
const nudge = 0.04
const bigNudge = 0.2
const zoomStep = 1.15

export function ImageCropper({
  image,
  crop,
  onCropChange,
  labels,
  className,
  testId,
}: ImageCropperProps) {
  const hintId = useId()
  const canvas = useRef<HTMLCanvasElement>(null)
  /* The latest crop and handler, for pointer and wheel events that outlive a render. */
  const latest = useRef({ crop, onCropChange, image })
  /* After render, not during it: a render may be thrown away. */
  useLayoutEffect(() => {
    latest.current = { crop, onCropChange, image }
  })
  /* Where each finger or the mouse is, while pressed. */
  const pointers = useRef(new Map<number, { x: number; y: number }>())

  /* Redraw on every change and whenever the view is resized, at the screen's density. */
  useEffect(() => {
    const element = canvas.current
    if (!element) return undefined
    const target: HTMLCanvasElement = element
    function paint(): void {
      const box = target.getBoundingClientRect()
      const density = window.devicePixelRatio || 1
      const pixels = Math.max(1, Math.round(box.width * density))
      if (target.width !== pixels) {
        target.width = pixels
        target.height = pixels
      }
      const context = target.getContext('2d')
      if (!context) return
      context.clearRect(0, 0, pixels, pixels)
      const kept = pixels * keptShare
      draw(context, image, crop, kept, (pixels - kept) / 2)
    }
    paint()
    const observer = new ResizeObserver(paint)
    observer.observe(target)
    return () => {
      observer.disconnect()
    }
  }, [image, crop])

  /** Source pixels per CSS pixel of the view, now. */
  function sourcePerPixel(): number {
    const width = canvas.current?.getBoundingClientRect().width ?? 1
    return sideOf(latest.current.image, latest.current.crop) / (width * keptShare)
  }

  /** A point on screen, from the view's centre, in source pixels. */
  function fromCentre(clientX: number, clientY: number): { x: number; y: number } {
    const box = canvas.current?.getBoundingClientRect()
    if (!box) return { x: 0, y: 0 }
    const per = sourcePerPixel()
    return {
      x: (clientX - box.left - box.width / 2) * per,
      y: (clientY - box.top - box.height / 2) * per,
    }
  }

  function change(next: Crop): void {
    latest.current.onCropChange(bounded(latest.current.image, next))
  }

  /* Wheel zoom needs a listener that may cancel the page's scroll, which React's is not. */
  useEffect(() => {
    const element = canvas.current
    if (!element) return undefined
    function onWheel(event: WheelEvent): void {
      event.preventDefault()
      const { image: picture, crop: now, onCropChange: report } = latest.current
      const at = fromCentre(event.clientX, event.clientY)
      report(zoomedAt(picture, now, now.zoom * Math.exp(-event.deltaY * 0.0015), at))
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      element.removeEventListener('wheel', onWheel)
    }
    /* Mounted once: everything it reads comes through `latest`. */
  }, [])

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>): void {
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
  }

  function onPointerMove(event: PointerEvent<HTMLCanvasElement>): void {
    const before = pointers.current.get(event.pointerId)
    if (!before) return
    const others = [...pointers.current.entries()].filter(([id]) => id !== event.pointerId)
    const now = { x: event.clientX, y: event.clientY }
    pointers.current.set(event.pointerId, now)
    const current = latest.current.crop
    const per = sourcePerPixel()
    const other = others[0]?.[1]
    if (other === undefined) {
      /* Dragging the picture right shows more of its left: the kept centre moves left. */
      change({
        ...current,
        x: current.x - (now.x - before.x) * per,
        y: current.y - (now.y - before.y) * per,
      })
      return
    }
    /* Two fingers: zoom by how far apart they moved, around the point between them, and follow it. */
    const apart = Math.hypot(before.x - other.x, before.y - other.y)
    const apartNow = Math.hypot(now.x - other.x, now.y - other.y)
    if (apart === 0) return
    const middle = { x: (before.x + other.x) / 2, y: (before.y + other.y) / 2 }
    const middleNow = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 }
    const zoomed = zoomedAt(
      latest.current.image,
      current,
      current.zoom * (apartNow / apart),
      fromCentre(middle.x, middle.y),
    )
    const perAfter = sourcePerPixel() * (current.zoom / zoomed.zoom)
    change({
      ...zoomed,
      x: zoomed.x - (middleNow.x - middle.x) * perAfter,
      y: zoomed.y - (middleNow.y - middle.y) * perAfter,
    })
  }

  function onPointerEnd(event: PointerEvent<HTMLCanvasElement>): void {
    pointers.current.delete(event.pointerId)
  }

  function onKeyDown(event: KeyboardEvent<HTMLCanvasElement>): void {
    const step = sideOf(image, crop) * (event.shiftKey ? bigNudge : nudge)
    /* Arrows move the picture the way a drag would. */
    const moves: Record<string, Partial<Crop>> = {
      ArrowLeft: { x: crop.x + step },
      ArrowRight: { x: crop.x - step },
      ArrowUp: { y: crop.y + step },
      ArrowDown: { y: crop.y - step },
    }
    const move = moves[event.key]
    if (move) {
      event.preventDefault()
      change({ ...crop, ...move })
      return
    }
    if (event.key === '+' || event.key === '=') {
      event.preventDefault()
      onCropChange(zoomedAt(image, crop, crop.zoom * zoomStep, { x: 0, y: 0 }))
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault()
      onCropChange(zoomedAt(image, crop, crop.zoom / zoomStep, { x: 0, y: 0 }))
    }
  }

  const limit = zoomLimit(image)
  /* The slider is linear in log space, so each step feels the same at any zoom. */
  const sliderMax = 100
  const sliderValue =
    limit <= 1 ? 0 : Math.round((Math.log(crop.zoom) / Math.log(limit)) * sliderMax)

  return (
    <div className={cn('flex w-full flex-col items-center gap-3', className)} data-testid={testId}>
      <div className="relative aspect-square w-full max-w-sm overflow-hidden rounded-2xl bg-stage">
        <canvas
          ref={canvas}
          tabIndex={0}
          role="img"
          aria-label={labels.area}
          aria-describedby={hintId}
          className="block size-full cursor-grab touch-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-volt active:cursor-grabbing"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onKeyDown={onKeyDown}
        />
        {/*
         * Outside the circle is dimmed: avatars show the photo round. The file
         * kept is still the square around it, so square avatars show its corners.
         */}
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          className="pointer-events-none absolute inset-0 size-full text-stage"
        >
          <path
            d="M0 0H100V100H0Z M10 50a40 40 0 1 0 80 0a40 40 0 1 0 -80 0Z"
            fillRule="evenodd"
            fill="currentColor"
            opacity="0.65"
          />
          <circle
            cx="50"
            cy="50"
            r="40"
            fill="none"
            className="stroke-on-stage"
            strokeWidth="0.5"
            opacity="0.8"
          />
        </svg>
      </div>
      <p id={hintId} className="text-center text-sm text-text-muted">
        {labels.hint}
      </p>
      <div className="flex w-full max-w-sm items-center gap-1">
        <IconButton
          label={labels.zoomOut}
          disabled={crop.zoom <= 1}
          data-testid="cropper-zoom-out"
          onClick={() => {
            onCropChange(zoomedAt(image, crop, crop.zoom / zoomStep, { x: 0, y: 0 }))
          }}
        >
          <ZoomOut aria-hidden="true" className="size-5" />
        </IconButton>
        <input
          type="range"
          aria-label={labels.zoom}
          min={0}
          max={sliderMax}
          value={sliderValue}
          disabled={limit <= 1}
          data-testid="cropper-zoom"
          className="h-11 min-w-0 flex-1 accent-action"
          onChange={(event) => {
            const zoom = Math.exp((Number(event.target.value) / sliderMax) * Math.log(limit))
            onCropChange(zoomedAt(image, crop, zoom, { x: 0, y: 0 }))
          }}
        />
        <IconButton
          label={labels.zoomIn}
          disabled={crop.zoom >= limit}
          data-testid="cropper-zoom-in"
          onClick={() => {
            onCropChange(zoomedAt(image, crop, crop.zoom * zoomStep, { x: 0, y: 0 }))
          }}
        >
          <ZoomIn aria-hidden="true" className="size-5" />
        </IconButton>
        <span aria-hidden="true" className="mx-1 h-6 w-px bg-border" />
        <IconButton
          label={labels.rotateLeft}
          data-testid="cropper-rotate-left"
          onClick={() => {
            onCropChange(turnedCrop(image, crop, -1))
          }}
        >
          <RotateCcw aria-hidden="true" className="size-5" />
        </IconButton>
        <IconButton
          label={labels.rotateRight}
          data-testid="cropper-rotate-right"
          onClick={() => {
            onCropChange(turnedCrop(image, crop, 1))
          }}
        >
          <RotateCw aria-hidden="true" className="size-5" />
        </IconButton>
      </div>
    </div>
  )
}
