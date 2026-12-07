import { useLayoutEffect, useRef, type RefObject } from 'react'

/* Positions that follow data or a pointer cannot be classes: they are set on the element itself. */

/** `left` and `top` in percent of its positioned parent. */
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

export function useFilled<Element extends HTMLElement>(
  fraction: number,
): RefObject<Element | null> {
  const ref = useRef<Element>(null)
  useLayoutEffect(() => {
    ref.current?.style.setProperty('width', `${String(Math.min(1, Math.max(0, fraction)) * 100)}%`)
  }, [fraction])
  return ref
}

/** So the notes over the picture line up with the picture itself, never with the bars beside it. */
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
