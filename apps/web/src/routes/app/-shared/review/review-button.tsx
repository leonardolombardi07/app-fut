import { type LoggingReview } from '@repo/domain'
import { useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { ScoreGauge } from './score-gauge'

/**
 * The assistant's way in, in a hub's header beside its other icons: the
 * score as a small ring, and a count of what needs a look. Like the board's
 * Sugestoes button, the state reads at a glance and one tap opens the list.
 */
export function ReviewButton({
  review,
  onOpen,
  onIntent,
  className,
}: {
  review: LoggingReview
  /** Sizes it beside its neighbours, such as a header's smaller icons. */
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
        <ScoreGauge score={review.score} />
        <span className="sr-only">{label}</span>
        {review.count > 0 ? (
          <span
            aria-hidden="true"
            className={cn(
              'absolute top-0.5 right-0.5 inline-flex min-w-4.5 items-center justify-center rounded-full px-1 text-xs leading-4.5 font-semibold text-surface tabular-nums',
              /* The colour of the worst, as the board's tips do. */
              review.items.some((item) => item.severity === 'danger') ? 'bg-danger' : 'bg-warning',
            )}
          >
            {review.count}
          </span>
        ) : null}
      </button>
    </Tooltip>
  )
}
