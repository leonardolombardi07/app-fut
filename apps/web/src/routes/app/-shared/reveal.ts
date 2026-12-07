/** A table wrapper that only scrolls sideways is passed over. */
function scrollerOf(element: Element): Element {
  for (let box = element.parentElement; box !== null; box = box.parentElement) {
    if (box === document.body || box === document.documentElement) break
    const { overflowY } = window.getComputedStyle(box)
    const scrolls = overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay'
    if (scrolls && box.scrollHeight > box.clientHeight) return box
  }
  return document.scrollingElement ?? document.documentElement
}

function marginsOf(element: Element): { top: number; bottom: number } {
  const style = window.getComputedStyle(element)
  return {
    top: Number.parseFloat(style.scrollMarginTop) || 0,
    bottom: Number.parseFloat(style.scrollMarginBottom) || 0,
  }
}

/** The least the scroller can move; a target taller than the view shows its top edge. */
function deltaFor(target: Element, scroller: Element): number {
  const page = scroller === document.scrollingElement || scroller === document.documentElement
  const view = page ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect()
  /* A box's own borders are not room to show anything in. */
  const top = page ? view.top : view.top + scroller.clientTop
  const bottom = page ? view.bottom : top + scroller.clientHeight
  const box = target.getBoundingClientRect()
  const margin = marginsOf(target)
  const above = box.top - margin.top - top
  const below = box.bottom + margin.bottom - bottom
  if (above < 0) return above
  if (below > 0) return Math.min(below, above)
  return 0
}

/**
 * Brings into view what a press just changed elsewhere in the same view. Not
 * `scrollIntoView`: that moves every box around the target, the page behind a
 * sticky panel included. Call it from the press itself, never on hover or
 * focus; it waits a frame so the target shows the change before it is
 * measured.
 */
export function reveal(target: { readonly current: Element | null }): void {
  window.requestAnimationFrame(() => {
    const element = target.current
    if (element === null) return
    const scroller = scrollerOf(element)
    const delta = deltaFor(element, scroller)
    if (delta === 0) return
    scroller.scrollBy({
      top: delta,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
  })
}
