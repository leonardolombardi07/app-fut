import { useDeferredValue, useLayoutEffect, useRef, type RefObject } from 'react'

/** The nearest ancestor that scrolls on its own (the full-screen panel's body), else the page. */
function scrollerOf(element: HTMLElement): HTMLElement | undefined {
  for (let parent = element.parentElement; parent !== null; parent = parent.parentElement) {
    const { overflowY } = getComputedStyle(parent)
    if (overflowY === 'auto' || overflowY === 'scroll') return parent
  }
  return undefined
}

/**
 * Keeps a profile's place when its tab changes. Where the reader had scrolled
 * past the tabs, the next tab is shown from its start, the tabs at the top;
 * otherwise nothing moves. Without it, a shorter tab replacing a longer one
 * shrinks the page and the browser pulls it back up, toward the header.
 *
 * Runs as the next tab is drawn, which `Tabs` does in the background: the
 * deferred value here is committed with it.
 */
export function useTabsInView(tabs: RefObject<HTMLElement | null>, tab: string): void {
  const drawn = useDeferredValue(tab)
  const last = useRef(drawn)
  useLayoutEffect(() => {
    if (last.current === drawn) return
    last.current = drawn
    const element = tabs.current
    if (!element) return
    const scroller = scrollerOf(element)
    const top = scroller === undefined ? 0 : scroller.getBoundingClientRect().top
    const past = element.getBoundingClientRect().top - top
    if (past >= 0) return
    if (scroller === undefined) window.scrollBy({ top: past })
    else scroller.scrollBy({ top: past })
  }, [tabs, drawn])
}
