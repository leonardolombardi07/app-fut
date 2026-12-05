import { displayName, sameAbout, type PlayerId, type ReviewAbout, type Session } from '@repo/domain'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { type GroupInsights, useMyReviews, usePlayers, useViewer } from '@/lib/data'
import { useReviewRefusal } from './eligibility'
import { reviewSheet } from './lazy-review-sheet'

/**
 * After a pelada, everyone the viewer may review from it: the quickest moment
 * to review, while the game is fresh. The sheet opens on the first one not
 * reviewed yet and moves on by itself; its list finds anyone by name, with
 * those already reviewed about this pelada marked, so it can be picked up later.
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
  /* Who the sheet opens on, fixed while it is open. */
  const [first, setFirst] = useState<PlayerId>()
  const about = useMemo<ReviewAbout>(
    () => ({ kind: 'session', sessionId: session.id }),
    [session.id],
  )

  const { candidates, pending } = useMemo(() => {
    const reviewed = new Set(
      mine
        .filter((review) => review.withdrawnAt === undefined && sameAbout(review.about, about))
        .map((review) => review.playerId),
    )
    const all = [...players.values()]
      .filter((player) => refusal(player.id, about) === null)
      .sort((a, b) => displayName(a).localeCompare(displayName(b)))
      .map((player) => player.id)
    return { candidates: all, pending: all.filter((id) => !reviewed.has(id)) }
  }, [about, mine, players, refusal])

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
        <div className="flex flex-wrap gap-2 max-sm:w-full">
          {/* Find someone by name, or see who is done: the list, with the reviewed marked. */}
          <Button
            variant="secondary"
            className="max-sm:flex-1"
            onClick={() => {
              setFirst(undefined)
              setOpen(true)
            }}
            {...reviewSheet.intent}
            data-testid="session-reviews-list"
          >
            <FormattedMessage id="review.session.pick" />
          </Button>
          {pending.length === 0 ? null : (
            <Button
              className="max-sm:flex-1"
              onClick={() => {
                setFirst(pending[0])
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
      </div>
      <reviewSheet.Sheet
        key={first ?? 'list'}
        open={open}
        onOpenChange={setOpen}
        groupId={session.groupId}
        playerIds={candidates}
        about={about}
        {...(first === undefined ? {} : { first })}
      />
    </Card>
  )
}
