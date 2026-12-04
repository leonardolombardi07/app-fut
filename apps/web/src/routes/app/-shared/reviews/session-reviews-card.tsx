import { currentReviews, displayName, type PlayerId, type Session } from '@repo/domain'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { type GroupInsights, useMyReviews, usePlayers, useViewer } from '@/lib/data'
import { useReviewRefusal } from './eligibility'
import { reviewSheet } from './lazy-review-sheet'

/**
 * After a pelada, everyone the viewer may review from it, one after another:
 * the quickest moment to review, while the game is fresh. Those already
 * reviewed about this pelada are left out, so the card can be picked up later.
 */
export function SessionReviewsCard({
  session,
  insights,
}: {
  session: Session
  insights: GroupInsights
}) {
  const intl = useIntl()
  const viewer = useViewer()
  const players = usePlayers()
  const refusal = useReviewRefusal(session.groupId, insights)
  const mine = useMyReviews(session.groupId, viewer.playerId)
  const [open, setOpen] = useState(false)
  /* Fixed while the sheet is open, so sending a review does not move the queue under it. */
  const [queue, setQueue] = useState<readonly PlayerId[]>([])

  const { candidates, pending } = useMemo(() => {
    const reviewed = new Set(
      currentReviews(mine)
        .filter((review) => review.sessionId === session.id)
        .map((review) => review.playerId),
    )
    const all = [...players.values()]
      .filter((player) => refusal(player.id, session) === null)
      .sort((a, b) => displayName(a).localeCompare(displayName(b)))
      .map((player) => player.id)
    return { candidates: all, pending: all.filter((id) => !reviewed.has(id)) }
  }, [mine, players, refusal, session])

  if (candidates.length === 0) return null
  const done = candidates.length - pending.length

  return (
    <Card className="flex flex-col gap-3" data-testid="session-reviews">
      <h2 className="font-semibold">
        <FormattedMessage id="review.session.title" />
      </h2>
      <p className="text-sm text-text-muted">
        {pending.length === 0 ? (
          <FormattedMessage id="review.session.allDone" />
        ) : (
          <FormattedMessage id="review.session.body" />
        )}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm tabular-nums">
          <FormattedMessage
            id="review.session.progress"
            values={{ done, total: candidates.length }}
          />
        </span>
        {pending.length === 0 ? null : (
          <Button
            className="max-sm:w-full"
            onClick={() => {
              setQueue(pending)
              setOpen(true)
            }}
            {...reviewSheet.intent}
            data-testid="session-reviews-open"
          >
            {done === 0
              ? intl.formatMessage({ id: 'review.session.start' })
              : intl.formatMessage({ id: 'review.session.continue' })}
          </Button>
        )}
      </div>
      <reviewSheet.Sheet
        open={open}
        onOpenChange={setOpen}
        groupId={session.groupId}
        playerIds={queue}
        sessionId={session.id}
      />
    </Card>
  )
}
