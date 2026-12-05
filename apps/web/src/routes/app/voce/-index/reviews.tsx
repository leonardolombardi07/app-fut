import { type GroupId } from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { reviewSheet } from '../../-shared/reviews/lazy-review-sheet'

/**
 * Reviewing someone from the person's own place, whatever the group: the
 * sheet asks which group when there are several, then finds the player by
 * name. A review from here is an overall impression unless the reviewer links
 * it to something.
 */
export function Reviews({ groupIds }: { groupIds: readonly [GroupId, ...GroupId[]] }) {
  const [open, setOpen] = useState(false)
  return (
    <Card className="flex flex-col gap-3" data-testid="you-reviews">
      <h2 className="font-semibold">
        <FormattedMessage id="review.you.title" />
      </h2>
      <p className="text-sm text-text-muted">
        <FormattedMessage id="review.you.body" />
      </p>
      <Button
        variant="secondary"
        className="self-start max-sm:w-full"
        onClick={() => {
          setOpen(true)
        }}
        {...reviewSheet.intent}
        data-testid="you-reviews-open"
      >
        <FormattedMessage id="review.you.action" />
      </Button>
      <reviewSheet.Sheet
        open={open}
        onOpenChange={setOpen}
        groupId={groupIds[0]}
        groups={groupIds}
      />
    </Card>
  )
}
