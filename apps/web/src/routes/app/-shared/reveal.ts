/**
 * Brings into view what a card or row just changed elsewhere in the same view
 * (the ranking a number switched, the calendar a measure re-coloured), so the
 * change is seen where it happened. Whichever box scrolls moves (the page, a
 * side panel, a full-screen view), only as far as needed: nothing moves if it
 * is already in sight. Smooth, and at once under reduced motion.
 *
 * Call it from the press itself, never on hover or focus. It waits a frame so
 * the target shows what the press changed before it is measured. Give the
 * target a `scroll-mt-*` where a sticky header would cover it.
 */
export function reveal(target: { readonly current: Element | null }): void {
  window.requestAnimationFrame(() => {
    target.current?.scrollIntoView({
      block: 'nearest',
      inline: 'nearest',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
  })
}
