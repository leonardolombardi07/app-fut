import { contradictionCost, scoreBand, type LoggingReview } from '@repo/domain'
import { ChevronDown } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { FieldHelp } from '@/components/ui/field'
import { cn } from '@/lib/cn'
import { bandText, ScoreGauge } from './score-gauge'

/**
 * The score in large, in words and as a ring, with how it is made behind a
 * disclosure: each part and how much of it is there, and what contradictions
 * cost. People trust a number they can take apart.
 */
export function ReviewSummary({ review, lead }: { review: LoggingReview; lead: string }) {
  const intl = useIntl()
  const { score } = review
  const band = score === null ? undefined : scoreBand(score)
  return (
    <div className="flex flex-col gap-3" data-testid="review-summary">
      <div className="flex items-center gap-4">
        <ScoreGauge score={score} size="lg" />
        <div className="min-w-0">
          {/* What the review is for sits behind the "?": the score is what people came for. */}
          <div className="flex items-center gap-1">
            <p className="text-lg font-semibold">
              {score === null ? (
                <FormattedMessage id="dataReview.score.none" />
              ) : (
                <FormattedMessage id="dataReview.score" values={{ score }} />
              )}
            </p>
            <FieldHelp label={intl.formatMessage({ id: 'dataReview.title' })} help={lead} />
          </div>
          {band === undefined ? null : (
            <p className={cn('text-sm font-semibold', bandText[band])}>
              <FormattedMessage id="dataReview.band" values={{ band }} />
            </p>
          )}
          {review.count > 0 ? (
            <p className="text-sm text-text-muted">
              <FormattedMessage id="dataReview.toCheck" values={{ count: review.count }} />
            </p>
          ) : null}
        </div>
      </div>
      {review.parts.length === 0 ? null : (
        <details className="group rounded-xl border border-border">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            <FormattedMessage id="dataReview.how" />
            <ChevronDown
              aria-hidden="true"
              className="size-4 transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="flex flex-col gap-2 border-t border-border px-3 py-3 text-sm">
            <p className="text-text-muted">
              <FormattedMessage id="dataReview.how.body" values={{ cost: contradictionCost }} />
            </p>
            <dl className="flex flex-col gap-1">
              {review.parts.map((part) => (
                <div key={part.part} className="flex justify-between gap-4">
                  <dt>
                    <FormattedMessage id="dataReview.part" values={{ part: part.part }} />
                  </dt>
                  <dd className="text-right tabular-nums">
                    {intl.formatNumber(part.value, { style: 'percent' })}
                  </dd>
                </div>
              ))}
            </dl>
            {review.contradictions > 0 ? (
              <p className="font-semibold text-danger">
                <FormattedMessage
                  id="dataReview.contradictions"
                  values={{
                    count: review.contradictions,
                    points: review.contradictions * contradictionCost,
                  }}
                />
              </p>
            ) : null}
          </div>
        </details>
      )}
    </div>
  )
}
