import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { IconButton } from './icon-button'

type Ends = { start: boolean; end: boolean }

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
 * Put it anywhere inside a `scroll-strip`, as a child; not inside a list
 * (`ul`), whose children must be items. A keyboard tabs through the items,
 * so the arrows are left out of the tab order and hidden from screen readers.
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

  /* Zero wide and sticky: the arrow hangs over the row's edge, above the items. */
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
