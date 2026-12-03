/**
 * The box that scrolls around `element`: the nearest ancestor that scrolls
 * vertically and has more than it shows (a side panel's body, a sheet, a
 * full-screen view), else the page. A table wrapper that only scrolls
 * sideways is passed over.
 */
function scrollerOf(element: Element): Element {
  for (let box = element.parentElement; box !== null; box = box.parentElement) {
    if (box === document.body || box === document.documentElement) break
    const { overflowY } = window.getComputedStyle(box)
    const scrolls = overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay'
    if (scrolls && box.scrollHeight > box.clientHeight) return box
  }
  return document.scrollingElement ?? document.documentElement
}

/** Pixels the target keeps clear above and below it (`scroll-mt-*`, `scroll-mb-*`). */
function marginsOf(element: Element): { top: number; bottom: number } {
  const style = window.getComputedStyle(element)
  return {
    top: Number.parseFloat(style.scrollMarginTop) || 0,
    bottom: Number.parseFloat(style.scrollMarginBottom) || 0,
  }
}

/**
 * How far the scroller moves so the target is in sight, the least it can:
 * nothing if it already is, its top edge if it is above or taller than the
 * view, its bottom edge if it is below.
 */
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
 * Brings into view what a card or row just changed elsewhere in the same view
 * (the ranking a number switched, the calendar a measure re-coloured), so the
 * change is seen where it happened. The box that scrolls around the target
 * moves (a side panel's body, a sheet, a full-screen view, or the page), only
 * as far as needed: nothing moves if it is already in sight. Smooth, and at
 * once under reduced motion.
 *
 * Not `scrollIntoView`: it moves every box around the target, the page behind
 * a sticky panel included, and its smooth scroll inside a panel's body was
 * seen not to happen. Scrolling the one box that holds the target is
 * predictable in a column, a sheet and a full-screen view alike.
 *
 * Call it from the press itself, never on hover or focus. It waits a frame so
 * the target shows what the press changed before it is measured. Give the
 * target a `scroll-mt-*` where a sticky header would cover it.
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
