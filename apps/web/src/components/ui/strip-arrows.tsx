import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { IconButton } from './icon-button'

type Ends = { start: boolean; end: boolean }

/**
 * Where a row that scrolls sideways stands: at its start, at its end, both
 * when it all fits. Measured on scroll and whenever the row or what is in it
 * changes size, so the arrows come and go with the content.
 */
function useEnds(strip: HTMLElement | null): Ends {
  const [ends, setEnds] = useState<Ends>({ start: true, end: true })
  useEffect(() => {
    if (strip === null) return
    const element = strip
    function measure() {
      const { scrollLeft, scrollWidth, clientWidth } = element
      const start = scrollLeft <= 4
      const end = scrollLeft + clientWidth >= scrollWidth - 4
      setEnds((was) => (was.start === start && was.end === end ? was : { start, end }))
    }
    measure()
    element.addEventListener('scroll', measure, { passive: true })
    const resized = new ResizeObserver(measure)
    resized.observe(element)
    for (const child of element.children) resized.observe(child)
    /* Items come and go (a filter, a new chip): watch them too. */
    const changed = new MutationObserver(() => {
      for (const child of element.children) resized.observe(child)
      measure()
    })
    changed.observe(element, { childList: true })
    return () => {
      element.removeEventListener('scroll', measure)
      resized.disconnect()
      changed.disconnect()
    }
  }, [strip])
  return ends
}

/**
 * The < and > of a row that scrolls sideways (a `scroll-strip`), for a mouse
 * from tablet width up: a phone swipes. Put it anywhere inside the row, as a
 * child: it measures the row it is in, and its two arrows place themselves at
 * the row's ends, staying in view while it scrolls, and show only while there
 * is more that way. They take no room of their own beyond the row's gap.
 *
 * Only a pointer needs them: a keyboard tabs through the items, which scroll
 * into view, so the arrows are left out of the tab order and of what a screen
 * reader reads. Not inside a list (`ul`), whose children must be items.
 */
export function StripArrows() {
  const intl = useIntl()
  const anchor = useRef<HTMLSpanElement>(null)
  const [strip, setStrip] = useState<HTMLElement | null>(null)
  const ends = useEnds(strip)

  useEffect(() => {
    setStrip(anchor.current?.parentElement ?? null)
  }, [])

  function page(direction: 1 | -1) {
    if (strip === null) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    strip.scrollBy({
      left: direction * strip.clientWidth * 0.8,
      behavior: reduce ? 'auto' : 'smooth',
    })
  }

  /* Zero wide and sticky at each end: the arrow hangs over the row's edge, above the items. */
  const edge = 'sticky z-10 hidden w-0 shrink-0 self-stretch'
  const arrow = 'absolute top-1/2 size-8 -translate-y-1/2 border border-border bg-surface shadow-sm'
  return (
    <>
      <span
        ref={anchor}
        aria-hidden="true"
        className={cn(edge, 'order-first left-0', !ends.start && 'md:block')}
        data-testid="strip-previous"
      >
        <IconButton
          label={intl.formatMessage({ id: 'strip.previous' })}
          tabIndex={-1}
          className={cn(arrow, 'left-0')}
          onClick={() => {
            page(-1)
          }}
        >
          <ChevronLeft aria-hidden="true" />
        </IconButton>
      </span>
      <span
        aria-hidden="true"
        className={cn(edge, 'order-last right-0', !ends.end && 'md:block')}
        data-testid="strip-next"
      >
        <IconButton
          label={intl.formatMessage({ id: 'strip.next' })}
          tabIndex={-1}
          className={cn(arrow, 'right-0')}
          onClick={() => {
            page(1)
          }}
        >
          <ChevronRight aria-hidden="true" />
        </IconButton>
      </span>
    </>
  )
}
