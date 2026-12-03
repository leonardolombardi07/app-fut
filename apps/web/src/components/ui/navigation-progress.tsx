import { useEffect, useRef } from 'react'
import { cn } from '@/lib/cn'

/** Milliseconds a navigation may take before the bar shows: a fast one shows nothing. */
const delay = 150
/** Milliseconds to creep towards the end while waiting, slower and slower. */
const trickle = 8000
/** How far the creep goes: the last stretch is left for when the page arrives. */
const reach = 0.9
const finish = 200
const fade = 300

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * A thin bar across the top while the next page loads, like nprogress. It
 * waits a moment before showing, creeps on while it waits, and when the page
 * arrives it fills and fades. Under reduced motion it only appears and
 * disappears. Decoration only: hidden from assistive technology, which hears
 * the new page instead.
 *
 * It animates on the element (Web Animations), so a navigation re-renders
 * nothing but this.
 */
export function NavigationProgress({
  active,
  fill = 'viewport',
}: {
  /** Whether something is loading. */
  active: boolean
  /** `viewport`: across the top of the window. `parent`: across the top of its box (a demo). */
  fill?: 'viewport' | 'parent'
}) {
  const bar = useRef<HTMLDivElement>(null)
  const shown = useRef(false)

  useEffect(() => {
    const element = bar.current
    if (!element) return undefined
    if (active) {
      const timer = window.setTimeout(() => {
        shown.current = true
        element.getAnimations().forEach((animation) => {
          animation.cancel()
        })
        if (reducedMotion()) {
          element.animate([{ opacity: 1, scale: `${String(reach)} 1` }], {
            duration: 0,
            fill: 'forwards',
          })
          return
        }
        element.animate(
          [
            { opacity: 1, scale: '0 1' },
            { opacity: 1, scale: `${String(reach)} 1` },
          ],
          { duration: trickle, easing: 'cubic-bezier(0.1, 0.7, 0.2, 1)', fill: 'forwards' },
        )
      }, delay)
      return function stop() {
        window.clearTimeout(timer)
      }
    }
    if (!shown.current) return undefined
    shown.current = false
    /* From wherever the creep had got to, not from the start. */
    const from = getComputedStyle(element).scale
    element.getAnimations().forEach((animation) => {
      animation.cancel()
    })
    if (reducedMotion()) {
      element.animate([{ opacity: 0 }], { duration: 0, fill: 'forwards' })
      return undefined
    }
    element.animate(
      [
        { opacity: 1, scale: from === 'none' ? '0 1' : from, offset: 0 },
        { opacity: 1, scale: '1', offset: finish / (finish + fade) },
        { opacity: 0, scale: '1', offset: 1 },
      ],
      { duration: finish + fade, easing: 'ease-out', fill: 'forwards' },
    )
    return undefined
  }, [active])

  return (
    <div
      ref={bar}
      aria-hidden="true"
      data-testid="navigation-progress"
      className={cn(
        'pointer-events-none inset-x-0 top-0 z-50 h-0.5 origin-left scale-x-0 bg-action opacity-0',
        fill === 'viewport' ? 'fixed' : 'absolute',
      )}
    />
  )
}
