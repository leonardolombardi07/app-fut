import { ToastAnchor } from '@/components/ui/toast'
import { Dialog } from '@base-ui/react/dialog'
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import { peekOver } from '../peek-over'

/**
 * Where a people table lives: one pane filling the room left below whatever
 * the screen shows above it, down to the bottom of the screen, so the toolbar
 * stays on top, the rows scroll under the column headers and the pages sit at
 * the bottom. A table that scrolls sideways is its own scroller, so its headers
 * cannot stick to the page.
 *
 * Full screen is a dialog over the page, not the browser's full screen API:
 * menus and sheets mount on the page body and would vanish behind an element
 * in full screen, and iPhones do not offer it. Sheets render inside it, so
 * they stack on top and Escape closes the top one first.
 */
export function TablePane({
  fullscreen,
  onFullscreenChange,
  caption,
  testId,
  children,
}: {
  fullscreen: boolean
  onFullscreenChange: (fullscreen: boolean) => void
  /** Names the dialog in full screen. */
  caption: string
  /** `<testId>-pane`, and `<testId>-fullscreen-view` in full screen. */
  testId: string
  children: ReactNode
}) {
  const pane = useRef<HTMLDivElement>(null)
  useFillRoom(pane, !fullscreen)
  return fullscreen ? (
    <Dialog.Root open onOpenChange={onFullscreenChange}>
      <Dialog.Portal>
        <Dialog.Popup
          {...peekOver}
          className="pt-safe pb-safe fixed inset-0 z-30 flex flex-col gap-3 bg-surface px-4 pt-4 text-text md:px-6"
          data-testid={`${testId}-fullscreen-view`}
        >
          <Dialog.Title className="sr-only">{caption}</Dialog.Title>
          <ToastAnchor at="top" />
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  ) : (
    /* The screen's last thing: on a phone it runs down to the bottom bar (`pb-nav`). */
    <div
      ref={pane}
      className="max-h-pane flex flex-col gap-3"
      data-flush-end
      data-testid={`${testId}-pane`}
    >
      {children}
    </div>
  )
}

/**
 * Below this share of the visible height, what is above the pane takes too
 * much: the pane then takes the whole height and the page scrolls to it.
 */
const leastShare = 0.5
/** Never shorter than this (px), so a few rows always show. */
const leastHeight = 320

/**
 * Sizes the pane to the room left in what scrolls it: the visible height less
 * everything above the pane and the padding below it. Only CSS cannot know
 * what sits above, which differs per screen and moves as it changes. The
 * height is set on the element, as column widths are, not as a class.
 */
function useFillRoom(pane: RefObject<HTMLDivElement | null>, active: boolean) {
  useLayoutEffect(() => {
    const element = pane.current
    if (!active || !element) return
    const scroller = scrollerOf(element)
    const chain = ancestorsUpTo(element, scroller)

    function fit() {
      if (!element) return
      const visible = scroller ? scroller.clientHeight : document.documentElement.clientHeight
      const visibleTop = scroller ? scroller.getBoundingClientRect().top : 0
      const scrolled = scroller ? scroller.scrollTop : window.scrollY
      const above = element.getBoundingClientRect().top - visibleTop + scrolled
      let below = 0
      for (const ancestor of chain) {
        const style = getComputedStyle(ancestor)
        below += parseFloat(style.paddingBottom) + parseFloat(style.borderBottomWidth)
      }
      const room = visible - above - below
      const height = room >= visible * leastShare ? room : visible - below
      element.style.maxHeight = 'none'
      element.style.height = `${String(Math.max(leastHeight, Math.floor(height)))}px`
    }

    fit()
    /* What is above can grow or shrink (a hint, a header that wraps), and the window can resize. */
    const observer = new ResizeObserver(fit)
    for (const ancestor of chain) observer.observe(ancestor)
    if (scroller) observer.observe(scroller)
    window.addEventListener('resize', fit)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', fit)
      element.style.removeProperty('height')
      element.style.removeProperty('max-height')
    }
  }, [pane, active])
}

/** The nearest box that scrolls the pane, or `undefined` for the page itself. */
function scrollerOf(element: HTMLElement): HTMLElement | undefined {
  for (
    let node = element.parentElement;
    node && node !== document.body;
    node = node.parentElement
  ) {
    const { overflowY } = getComputedStyle(node)
    if (overflowY === 'auto' || overflowY === 'scroll') return node
  }
  return undefined
}

/** The boxes between the pane and its scroller, whose bottom padding is room the pane cannot take. */
function ancestorsUpTo(element: HTMLElement, scroller: HTMLElement | undefined): HTMLElement[] {
  const chain: HTMLElement[] = []
  for (
    let node = element.parentElement;
    node && node !== scroller && node !== document.documentElement;
    node = node.parentElement
  ) {
    chain.push(node)
  }
  return chain
}
