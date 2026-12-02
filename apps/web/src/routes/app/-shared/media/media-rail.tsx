import { type Media } from '@repo/domain'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/cn'
import { MediaCard, type CardText, type NoteCounts } from './media-card'

/**
 * A row of media cards that scrolls sideways: a finger swipes it, a mouse
 * uses the arrows at its ends, which show only while there is more that way.
 * Cards snap, so a swipe never stops on half a card.
 */
export function MediaRail({
  media,
  textOf,
  notes,
  label,
  after,
}: {
  media: readonly Media[]
  textOf: CardText
  notes: NoteCounts
  /** Names the row for a screen reader. */
  label: string
  /** A last tile, such as the way to add more. */
  after?: ReactNode
}) {
  const intl = useIntl()
  const list = useRef<HTMLUListElement>(null)
  const [ends, setEnds] = useState({ start: true, end: true })

  useEffect(() => {
    const element = list.current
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
  }, [media.length])

  function page(direction: 1 | -1) {
    const element = list.current
    if (!element) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    element.scrollBy({
      left: direction * element.clientWidth * 0.9,
      behavior: reduce ? 'auto' : 'smooth',
    })
  }

  return (
    <div className="relative">
      <ul
        ref={list}
        aria-label={label}
        className="scroll-thin -mx-1 flex snap-x snap-mandatory scroll-px-1 gap-3 overflow-x-auto px-1 pb-2"
        data-testid="media-rail"
      >
        {media.map((row) => {
          const { title, subtitle } = textOf(row)
          return (
            <li key={row.id} className="w-64 shrink-0 snap-start sm:w-72 2xl:w-80">
              <MediaCard
                media={row}
                title={title}
                subtitle={subtitle}
                notes={notes.get(row.id) ?? 0}
              />
            </li>
          )
        })}
        {after === undefined ? null : <li className="w-40 shrink-0 snap-start sm:w-48">{after}</li>}
      </ul>
      {/* Only a mouse needs them: a finger swipes, a keyboard tabs through the cards. */}
      <div className="pointer-events-none absolute inset-y-0 -inset-x-3 hidden items-center justify-between pb-2 pointer-fine:flex">
        <IconButton
          label={intl.formatMessage({ id: 'media.rail.previous' })}
          tabIndex={-1}
          onClick={() => {
            page(-1)
          }}
          className={cn(
            'pointer-events-auto border border-border bg-surface shadow-md transition-opacity',
            ends.start && 'invisible opacity-0',
          )}
        >
          <ChevronLeft aria-hidden="true" />
        </IconButton>
        <IconButton
          label={intl.formatMessage({ id: 'media.rail.next' })}
          tabIndex={-1}
          onClick={() => {
            page(1)
          }}
          className={cn(
            'pointer-events-auto border border-border bg-surface shadow-md transition-opacity',
            ends.end && 'invisible opacity-0',
          )}
        >
          <ChevronRight aria-hidden="true" />
        </IconButton>
      </div>
    </div>
  )
}
