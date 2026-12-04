import { currentReviews, type GroupId, type Player } from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { type GroupInsights, useMyReviews, useViewer } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { ScoreChip } from '../skill/score-chip'
import { useReviewRefusal } from './eligibility'
import { reviewSheet } from './lazy-review-sheet'

/**
 * The viewer's review of a player, one tap from the overview: what they said
 * last and the way to review. Shown only to whoever may review them; the
 * reviews themselves are on their own tab.
 */
export function QuickReviewCard({
  player,
  groupId,
  insights,
}: {
  player: Player
  groupId: GroupId
  insights: GroupInsights
}) {
  const intl = useIntl()
  const format = useFormat()
  const viewer = useViewer()
  const mine = useMyReviews(groupId, viewer.playerId)
  const refusal = useReviewRefusal(groupId, insights)(player.id)
  const [open, setOpen] = useState(false)
  if (refusal !== null) return null
  const counts = currentReviews(mine.filter((review) => review.playerId === player.id))[0]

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
        playerIds={[player.id]}
      />
    </Card>
  )
}
