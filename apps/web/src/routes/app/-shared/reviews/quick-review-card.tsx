import { currentReviews, type GroupId, type Player } from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { usePlayerReviewsView, useReviewOptions } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { ScoreChip } from '../skill/score-chip'
import { reviewSheet } from './lazy-review-sheet'

/** Shown only to whoever may review them; the reviews themselves are on their own tab. */
export function QuickReviewCard({ player, groupId }: { player: Player; groupId: GroupId }) {
  const intl = useIntl()
  const format = useFormat()
  /* Both asked of the API, which enforces the rule; the reviews tab reads the same answers. */
  const options = useReviewOptions({ groupId, playerId: player.id })
  const mine = usePlayerReviewsView(groupId, player.id)?.mine ?? []
  const [open, setOpen] = useState(false)
  /* No answer: the group refused the viewer, who may not review anyone in it. */
  if (options === undefined || options.refusal !== undefined) return null
  const counts = currentReviews(mine)[0]

  return (
    <Card className="flex flex-wrap items-center justify-between gap-3" data-testid="quick-review">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="font-semibold">
          <FormattedMessage id="review.mine.title" />
        </p>
        <p className="flex items-center gap-2 text-sm text-text-muted">
          {counts === undefined ? (
            <FormattedMessage id="review.mine.none" />
          ) : (
            <>
              <ScoreChip value={counts.overall} size="sm" />
              <FormattedMessage
                id="review.mine.current"
                values={{ date: format.date(counts.at) }}
              />
            </>
          )}
        </p>
      </div>
      <Button
        variant="secondary"
        className="max-sm:w-full"
        onClick={() => {
          setOpen(true)
        }}
        {...reviewSheet.intent}
        data-testid="quick-review-open"
      >
        {counts === undefined
          ? intl.formatMessage({ id: 'review.action.review' })
          : intl.formatMessage({ id: 'review.action.again' })}
      </Button>
      <reviewSheet.Sheet
        open={open}
        onOpenChange={setOpen}
        groupId={groupId}
        playerId={player.id}
      />
    </Card>
  )
}
