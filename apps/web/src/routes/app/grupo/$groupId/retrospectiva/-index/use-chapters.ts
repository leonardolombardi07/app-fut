import { useEffect, useRef, useState, type RefObject } from 'react'

/*
 * Moving through the story: which chapter is on screen, and the step to
 * another by button, by menu and by key. Scrolling itself stays the browser's.
 */

function chaptersOf(scroller: HTMLElement): HTMLElement[] {
  return [...scroller.querySelectorAll<HTMLElement>('[data-chapter]')]
}

function motion(): ScrollBehavior {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
}

/** Which way a key steps; `undefined` leaves it to the browser. */
function stepOf(event: KeyboardEvent): 'next' | 'previous' | 'first' | 'last' | undefined {
  switch (event.key) {
    case 'ArrowDown':
    case 'ArrowRight':
    case 'PageDown':
      return 'next'
    case 'ArrowUp':
    case 'ArrowLeft':
    case 'PageUp':
      return 'previous'
    case ' ':
      return event.shiftKey ? 'previous' : 'next'
    case 'Home':
      return 'first'
    case 'End':
      return 'last'
    default:
      return undefined
  }
}

/** Something focused that has its own use for the key: a menu, a field, a dialog, a button's space. */
function keepsKey(event: KeyboardEvent): boolean {
  if (!(event.target instanceof Element)) return false
  const own =
    event.key === ' '
      ? 'a, button, input, textarea, select, [role="dialog"], [role="menu"], [role="listbox"]'
      : 'input, textarea, select, [aria-haspopup], [role="dialog"], [role="menu"], [role="listbox"]'
  return event.target.closest(own) !== null
}

export function useChapters(
  scroller: RefObject<HTMLElement | null>,
  count: number,
): { active: number; goTo: (index: number) => void; step: (by: 1 | -1) => void } {
  const [active, setActive] = useState(0)
  /* Where a smooth scroll is heading, so quick presses count from there. */
  const heading = useRef<number>(undefined)

  useEffect(() => {
    const root = scroller.current
    if (root === null) return
    const chapters = chaptersOf(root)
    /* The chapter that crosses the middle of the frame. */
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          const index = chapters.findIndex((chapter) => chapter === entry.target)
          if (index !== -1) setActive(index)
        }
      },
      { root, rootMargin: '-50% 0px -50% 0px' },
    )
    for (const chapter of chapters) observer.observe(chapter)
    function arrived(): void {
      heading.current = undefined
    }
    root.addEventListener('scrollend', arrived)
    root.addEventListener('pointerdown', arrived)
    root.addEventListener('wheel', arrived, { passive: true })
    return () => {
      observer.disconnect()
      root.removeEventListener('scrollend', arrived)
      root.removeEventListener('pointerdown', arrived)
      root.removeEventListener('wheel', arrived)
    }
  }, [scroller, count])

  function goTo(index: number): void {
    const root = scroller.current
    if (root === null) return
    const target = Math.min(Math.max(index, 0), count - 1)
    const chapter = chaptersOf(root)[target]
    if (chapter === undefined) return
    heading.current = target
    root.scrollTo({ top: chapter.offsetTop, behavior: motion() })
  }

  /** A chapter taller than the frame is read to its end before the next one. */
  function step(by: 1 | -1): void {
    const root = scroller.current
    if (root === null) return
    const at = heading.current ?? active
    const chapter = chaptersOf(root)[at]
    if (chapter !== undefined && heading.current === undefined) {
      const left =
        by === 1
          ? chapter.offsetTop + chapter.offsetHeight - (root.scrollTop + root.clientHeight)
          : root.scrollTop - chapter.offsetTop
      if (left > 8) {
        const most = Math.min(left, root.clientHeight * 0.8)
        root.scrollBy({ top: by * most, behavior: motion() })
        return
      }
    }
    goTo(at + by)
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
      if (keepsKey(event)) return
      /* Under a modal, which sets the document's overflow. */
      const locked = [document.documentElement, document.body].some(
        (element) => element.style.overflowY === 'hidden',
      )
      const to = locked ? undefined : stepOf(event)
      if (to === undefined) return
      /* Also keeps the shell from scrolling its own column (`watchPageKeys`). */
      event.preventDefault()
      if (to === 'first') goTo(0)
      else if (to === 'last') goTo(count - 1)
      else step(to === 'next' ? 1 : -1)
    }
    /* On the way down, so it answers before the shell's own listener. */
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
    }
  })

  return { active, goTo, step }
}
