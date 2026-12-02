import { useLayoutEffect, useRef, type RefObject } from 'react'

/*
 * Positions that follow data or a pointer (a note at 37% across, a marker at
 * 1:05 of a video) cannot be classes. Like the side panel's width and the
 * drag ghost, they are set on the element itself.
 */

/** Places an element at a fraction of its positioned parent: `left` and `top` in percent. */
export function usePlaced<Element extends HTMLElement>(
  x: number,
  y?: number,
): RefObject<Element | null> {
  const ref = useRef<Element>(null)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    element.style.setProperty('left', `${String(x * 100)}%`)
    if (y !== undefined) element.style.setProperty('top', `${String(y * 100)}%`)
  }, [x, y])
  return ref
}

/** Sets an element's width to a fraction of its parent, as a progress bar's fill. */
export function useFilled<Element extends HTMLElement>(
  fraction: number,
): RefObject<Element | null> {
  const ref = useRef<Element>(null)
  useLayoutEffect(() => {
    ref.current?.style.setProperty('width', `${String(Math.min(1, Math.max(0, fraction)) * 100)}%`)
  }, [fraction])
  return ref
}

/**
 * Sizes `box` to the largest rectangle of the media's shape that fits in
 * `frame`, so whatever lies over the picture (its notes) lines up with the
 * picture itself and never with the bars beside it.
 */
export function useFitted(
  frame: RefObject<HTMLElement | null>,
  box: RefObject<HTMLElement | null>,
  width: number,
  height: number,
): void {
  useLayoutEffect(() => {
    const outer = frame.current
    const inner = box.current
    if (!outer || !inner) return
    function fit() {
      if (!outer || !inner) return
      const scale = Math.min(outer.clientWidth / width, outer.clientHeight / height)
      inner.style.setProperty('width', `${String(Math.floor(width * scale))}px`)
      inner.style.setProperty('height', `${String(Math.floor(height * scale))}px`)
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(outer)
    return () => {
      observer.disconnect()
    }
  }, [frame, box, width, height])
}
