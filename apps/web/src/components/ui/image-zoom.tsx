import { Dialog } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
import { useCallback, useRef, useState, type ReactElement } from 'react'
import { IconButton } from './icon-button'
import { Tooltip } from './tooltip'

/** What the zoom says. Required as a whole, so a zoom never lacks a name. */
export type ImageZoomLabels = {
  /** Names the thumbnail as a control, e.g. "Ampliar a foto de Ana Souza". */
  open: string
  /** What the picture shows: the zoomed view's title and the image's text alternative. */
  title: string
  close: string
}

/** A box on screen, in CSS pixels. */
type Box = {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/** One frame of the zoom: where the picture sits and what of it shows. */
type Frame = { readonly transform: string; readonly clipPath: string; readonly opacity: number }

const easing = 'cubic-bezier(0.2, 0, 0, 1)'
const openMs = 320
const closeMs = 260
/** With reduced motion the picture does not travel: it only fades, briefly. */
const fadeMs = 120

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** The inside of an element's border, where its picture is drawn. */
function innerBox(element: HTMLElement): Box {
  const outer = element.getBoundingClientRect()
  return {
    left: outer.left + element.clientLeft,
    top: outer.top + element.clientTop,
    width: element.clientWidth,
    height: element.clientHeight,
  }
}

/**
 * A corner radius as drawn: the computed value clamped to half the shorter
 * side, because `rounded-full` computes to an effectively infinite length,
 * which would not ease towards a small one.
 */
function cornerRadius(element: HTMLElement, box: Box): number {
  const radius = Number.parseFloat(getComputedStyle(element).borderTopLeftRadius)
  return Math.min(Number.isFinite(radius) ? radius : 0, Math.min(box.width, box.height) / 2)
}

/**
 * The frame that lays the zoomed picture exactly over its thumbnail. The
 * thumbnail covers its box (`object-cover`), so the picture is scaled until it
 * covers that box too, centred on it, and clipped to it, corners included.
 * The clip is in the picture's own, unscaled coordinates.
 */
function thumbnailFrame(picture: Box, thumbnail: Box, thumbnailRadius: number): Frame {
  const scale = Math.max(thumbnail.width / picture.width, thumbnail.height / picture.height)
  const x = thumbnail.left + thumbnail.width / 2 - (picture.left + picture.width / 2)
  const y = thumbnail.top + thumbnail.height / 2 - (picture.top + picture.height / 2)
  const insetX = (picture.width - thumbnail.width / scale) / 2
  const insetY = (picture.height - thumbnail.height / scale) / 2
  return {
    transform: `translate(${x}px, ${y}px) scale(${scale})`,
    clipPath: `inset(${insetY}px ${insetX}px round ${thumbnailRadius / scale}px)`,
    opacity: 1,
  }
}

/** The frame at rest: the whole picture, where the layout put it. */
function restingFrame(radius: number): Frame {
  return { transform: 'none', clipPath: `inset(0px round ${radius}px)`, opacity: 1 }
}

/** Where an element is drawn right now, mid-animation included. */
function currentFrame(element: HTMLElement): Frame {
  const style = getComputedStyle(element)
  return { transform: style.transform, clipPath: style.clipPath, opacity: Number(style.opacity) }
}

/**
 * The picture's frames from its thumbnail to its place, or `undefined` when the
 * thumbnail is not on screen to travel from (it went away, or it is hidden).
 */
function journey(image: HTMLImageElement, trigger: HTMLElement | null): [Frame, Frame] | undefined {
  if (trigger?.isConnected !== true) return undefined
  const thumbnail = innerBox(trigger)
  if (thumbnail.width === 0 || thumbnail.height === 0) return undefined
  const picture = image.getBoundingClientRect()
  if (picture.width === 0 || picture.height === 0) return undefined
  const radius = cornerRadius(image, picture)
  return [
    thumbnailFrame(picture, thumbnail, cornerRadius(trigger, thumbnail)),
    restingFrame(radius),
  ]
}

/** A frame that only fades, for reduced motion or a thumbnail that is gone. */
function faded(frame: Frame): Frame {
  return { ...frame, opacity: 0 }
}

/**
 * Click a thumbnail to see its picture full screen; click anywhere, scroll,
 * swipe or press Escape to put it back. The picture grows out of the
 * thumbnail and shrinks back into it, so it is clear where it came from.
 *
 * The zoomed picture's place is plain layout: centred, never wider or taller
 * than the window, and never past its own size, so a small photo is not
 * blurred by stretching. Only the journey is measured, and it is played with
 * the Web Animations API, so it can start from wherever an interrupted one
 * left off and nothing needs an inline style.
 *
 * `children` is the thumbnail: a button-like element (it receives the trigger
 * props) whose children are drawn over its whole inside with `object-cover`.
 * Its children are hidden while the picture is out: keyed on `aria-expanded`,
 * which only the dialog sets, because the tooltip also sets `data-popup-open`.
 */
export function ImageZoom({
  src,
  labels,
  children,
  testId,
}: {
  src: string
  labels: ImageZoomLabels
  children: ReactElement<Record<string, unknown>>
  testId?: string | undefined
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const image = useRef<HTMLImageElement>(null)
  const backdrop = useRef<HTMLDivElement>(null)
  /* Set while the picture travels back, so a second request does not start another journey. */
  const closing = useRef(false)
  /* A swipe in progress: where the finger went down. */
  const swipe = useRef<{ readonly pointerId: number; readonly y: number }>(undefined)

  const zoomIn = useCallback((element: HTMLImageElement | null) => {
    image.current = element
    if (element === null) return undefined
    let cancelled = false
    function play(picture: HTMLImageElement) {
      if (cancelled) return
      /* Measured at rest: a journey already under way would move the picture being measured. */
      for (const animation of picture.getAnimations()) animation.cancel()
      const frames = reducedMotion() ? undefined : journey(picture, trigger.current)
      const resting = restingFrame(cornerRadius(picture, picture.getBoundingClientRect()))
      picture.animate(frames ?? [faded(resting), resting], {
        duration: frames === undefined ? fadeMs : openMs,
        easing,
        fill: 'both',
      })
    }
    /* Already decoded (it is the thumbnail's own file), it starts before the first paint. */
    if (element.complete && element.naturalWidth > 0) play(element)
    else {
      element.decode().then(
        () => {
          play(element)
        },
        () => {
          play(element)
        },
      )
    }
    /* Also run between two attachments of the same element (React's Strict Mode does that). */
    return () => {
      cancelled = true
      image.current = null
      for (const animation of element.getAnimations()) animation.cancel()
    }
  }, [])

  const fadeBackdropIn = useCallback((element: HTMLDivElement | null) => {
    backdrop.current = element
    if (element === null) return undefined
    const fade = element.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: reducedMotion() ? fadeMs : openMs,
      easing,
      fill: 'both',
    })
    return () => {
      backdrop.current = null
      fade.cancel()
    }
  }, [])

  const zoomOut = useCallback(async () => {
    const picture = image.current
    if (closing.current) return
    if (picture === null) {
      setOpen(false)
      return
    }
    closing.current = true
    /* From wherever the picture is now, which is mid-way when the opening is cut short. */
    const from = currentFrame(picture)
    for (const animation of picture.getAnimations()) animation.cancel()
    const frames = reducedMotion() ? undefined : journey(picture, trigger.current)
    const duration = frames === undefined ? fadeMs : closeMs
    const to = frames === undefined ? faded(from) : frames[0]
    const travels = [picture.animate([from, to], { duration, easing, fill: 'both' }).finished]
    const scrim = backdrop.current
    if (scrim !== null) {
      const opacity = Number(getComputedStyle(scrim).opacity)
      for (const animation of scrim.getAnimations()) animation.cancel()
      travels.push(
        scrim.animate([{ opacity }, { opacity: 0 }], { duration, easing, fill: 'both' }).finished,
      )
    }
    /* A journey cut off by the zoom unmounting rejects; it is over either way. */
    await Promise.allSettled(travels)
    closing.current = false
    setOpen(false)
  }, [])

  function close() {
    void zoomOut()
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (next) setOpen(true)
        else close()
      }}
    >
      <Tooltip label={labels.open}>
        <Dialog.Trigger
          ref={trigger}
          aria-label={labels.open}
          data-testid={testId}
          className="cursor-zoom-in aria-expanded:*:invisible"
          render={children}
        />
      </Tooltip>
      <Dialog.Portal>
        <Dialog.Backdrop ref={fadeBackdropIn} className="fixed inset-0 z-50 bg-surface opacity-0" />
        <Dialog.Popup
          className="fixed inset-0 z-50 flex cursor-zoom-out touch-none items-center justify-center p-4 outline-none md:p-10"
          data-testid={testId === undefined ? undefined : `${testId}-zoomed`}
          onClick={close}
          onWheel={close}
          onPointerDown={(event) => {
            if (event.pointerType !== 'mouse')
              swipe.current = { pointerId: event.pointerId, y: event.clientY }
          }}
          onPointerUp={(event) => {
            const start = swipe.current
            swipe.current = undefined
            /* A flick up or down puts it back, as on a phone's photo viewer. */
            if (start?.pointerId === event.pointerId && Math.abs(event.clientY - start.y) > 48)
              close()
          }}
          onPointerCancel={() => {
            swipe.current = undefined
          }}
        >
          <Dialog.Title className="sr-only">{labels.title}</Dialog.Title>
          <img
            ref={zoomIn}
            src={src}
            alt={labels.title}
            draggable={false}
            className="max-h-full max-w-full rounded-2xl object-contain opacity-0 select-none"
          />
          <Dialog.Close
            render={
              <IconButton
                label={labels.close}
                className="absolute top-2 right-2 bg-surface md:top-4 md:right-4"
              >
                <X aria-hidden="true" />
              </IconButton>
            }
          />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
