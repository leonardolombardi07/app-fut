import { type LoggingReview } from '@repo/domain'
import { useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { ScoreGauge } from './score-gauge'

/** The score as a small ring, and a count of what needs a look. */
export function ReviewButton({
  review,
  onOpen,
  onIntent,
  className,
}: {
  review: LoggingReview
  className?: string
  onOpen: () => void
  /** Fetches the list's code as a pointer, a finger or focus comes near. */
  onIntent?: () => void
}) {
  const intl = useIntl()
  const label = intl.formatMessage(
    { id: 'dataReview.open' },
    { score: review.score === null ? 'none' : String(review.score), count: review.count },
  )
  return (
    <Tooltip label={label}>
      <button
        type="button"
        data-testid="review-open"
        onClick={onOpen}
        onPointerEnter={onIntent}
        onFocus={onIntent}
        onTouchStart={onIntent}
        className={cn(
          'relative inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action',
          className,
        )}
      >
        {/*
          The count sits on the ring's corner, pushed outward, so it never
          covers the score inside: the button shrinks to the ring on wider
          headers, so its own corner is no anchor.
        */}
        <span className="relative inline-flex">
          <ScoreGauge score={review.score} />
          {review.count > 0 ? (
            <span
              aria-hidden="true"
              className={cn(
                'absolute -top-2 -right-2.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-xs leading-none font-semibold text-surface tabular-nums',
                /* The colour of the worst, as the board's tips do. */
                review.items.some((item) => item.severity === 'danger')
                  ? 'bg-danger'
                  : 'bg-warning',
              )}
            >
              {review.count}
            </span>
          ) : null}
        </span>
        <span className="sr-only">{label}</span>
      </button>
    </Tooltip>
  )
}
