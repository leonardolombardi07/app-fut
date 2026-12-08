/**
 * What scrolls a screen. From tablet width up it is the shell's content column
 * (`scroll-page`), so the document never has a scrollbar and nothing fixed
 * leaves its room uncovered; on phones it is the document, which keeps the
 * browser's own bar hiding and the status-bar tap.
 */

/** The attribute the shell puts on its content column. */
export const shellScrollerAttribute = 'data-shell-scroller'

/** The shell's column while it scrolls on its own; none on a phone or outside the shell. */
export function shellScroller(): HTMLElement | undefined {
  const element = document.querySelector<HTMLElement>(`[${shellScrollerAttribute}]`)
  if (element === null) return undefined
  const { overflowY } = getComputedStyle(element)
  return overflowY === 'auto' || overflowY === 'scroll' ? element : undefined
}

export function pageScrollTop(): number {
  return shellScroller()?.scrollTop ?? window.scrollY
}

/** The height of what the page is seen through. */
export function pageViewHeight(): number {
  return shellScroller()?.clientHeight ?? window.innerHeight
}

export function scrollPageTo(options: ScrollToOptions): void {
  const scroller = shellScroller()
  if (scroller === undefined) window.scrollTo(options)
  else scroller.scrollTo(options)
}

export function scrollPageBy(options: ScrollToOptions): void {
  const scroller = shellScroller()
  if (scroller === undefined) window.scrollBy(options)
  else scroller.scrollBy(options)
}

/**
 * Listens on both, since a resize across the tablet width changes which one
 * scrolls. Returns the function that stops it.
 */
export function onPageScroll(listener: () => void): () => void {
  const element = document.querySelector<HTMLElement>(`[${shellScrollerAttribute}]`)
  window.addEventListener('scroll', listener, { passive: true })
  element?.addEventListener('scroll', listener, { passive: true })
  return function stop() {
    window.removeEventListener('scroll', listener)
    element?.removeEventListener('scroll', listener)
  }
}

/** What a key scrolls by, as shares of the view's height or in pixels. */
function stepFor(
  event: KeyboardEvent,
  view: number,
): ScrollToOptions | 'top' | 'bottom' | undefined {
  if (event.ctrlKey || event.metaKey || event.altKey) return undefined
  const page = Math.max(view * 0.875, view - 40)
  switch (event.key) {
    case ' ':
      return { top: event.shiftKey ? -page : page }
    case 'PageDown':
      return { top: page }
    case 'PageUp':
      return { top: -page }
    case 'ArrowDown':
      return { top: 40 }
    case 'ArrowUp':
      return { top: -40 }
    case 'Home':
      return 'top'
    case 'End':
      return 'bottom'
    default:
      return undefined
  }
}

/**
 * With nothing focused, the browser sends the scrolling keys to the document,
 * which no longer scrolls from tablet width up: they are passed to the shell's
 * column. Anything focused keeps the browser's own handling, and so does a
 * page under a modal, which sets the document's overflow.
 */
export function watchPageKeys(): () => void {
  function onKey(event: KeyboardEvent) {
    if (event.defaultPrevented || event.target !== document.body) return
    const locked = [document.documentElement, document.body].some(
      (element) => element.style.overflowY === 'hidden',
    )
    if (locked) return
    const scroller = shellScroller()
    if (scroller === undefined) return
    const step = stepFor(event, scroller.clientHeight)
    if (step === undefined) return
    event.preventDefault()
    if (step === 'top') scroller.scrollTo({ top: 0 })
    else if (step === 'bottom') scroller.scrollTo({ top: scroller.scrollHeight })
    else scroller.scrollBy(step)
  }
  window.addEventListener('keydown', onKey)
  return function stop() {
    window.removeEventListener('keydown', onKey)
  }
}
