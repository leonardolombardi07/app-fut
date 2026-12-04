import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'

/**
 * A titled row of cards to start from that scrolls sideways: a finger swipes
 * it, and from tablet width up the < and > beside the title page through it
 * for a mouse, a keyboard or anyone who does not know a row can swipe. The
 * arrows show only while the row overflows, and each is off at its end. There
 * is never a bar: on a phone the cut-off card says there is more, and wider
 * the arrows do the bar's job.
 */
export function SourceCarousel({
  title,
  count,
  children,
}: {
  title: ReactNode
  /** How many cards: the overflow is measured again when it changes. */
  count: number
  children: ReactNode
}) {
  const intl = useIntl()
  const titleId = useId()
  const row = useRef<HTMLDivElement>(null)
  const [ends, setEnds] = useState({ start: true, end: true })

  useEffect(() => {
    const element = row.current
    if (!element) return
    function measure() {
      if (!element) return
      const { scrollLeft, scrollWidth, clientWidth } = element
      setEnds({ start: scrollLeft <= 4, end: scrollLeft + clientWidth >= scrollWidth - 4 })
    }
    measure()
    element.addEventListener('scroll', measure, { passive: true })
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => {
      element.removeEventListener('scroll', measure)
      observer.disconnect()
    }
  }, [count])

  function page(direction: 1 | -1) {
    const element = row.current
    if (!element) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    element.scrollBy({
      left: direction * element.clientWidth * 0.8,
      behavior: reduce ? 'auto' : 'smooth',
    })
  }

  const overflows = !(ends.start && ends.end)
  return (
    /* A group, not a fieldset: a legend cannot share its row with the arrows. */
    <div role="group" aria-labelledby={titleId} className="flex min-w-0 flex-col gap-2">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <span id={titleId} className="text-sm font-semibold">
          {title}
        </span>
        {overflows ? (
          <div className="hidden shrink-0 gap-1 md:flex">
            <IconButton
              label={intl.formatMessage({ id: 'create.session.from.previous' })}
              disabled={ends.start}
              className="border border-border"
              data-testid="schedule-from-previous"
              onClick={() => {
                page(-1)
              }}
            >
              <ChevronLeft aria-hidden="true" />
            </IconButton>
            <IconButton
              label={intl.formatMessage({ id: 'create.session.from.next' })}
              disabled={ends.end}
              className="border border-border"
              data-testid="schedule-from-next"
              onClick={() => {
                page(1)
              }}
            >
              <ChevronRight aria-hidden="true" />
            </IconButton>
          </div>
        ) : null}
      </div>
      <div
        ref={row}
        className="scroll-strip -mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-1"
      >
        {children}
      </div>
    </div>
  )
}
