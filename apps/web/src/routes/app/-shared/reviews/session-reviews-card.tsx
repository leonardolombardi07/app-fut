import {
  displayName,
  sameAbout,
  type AboutHistory,
  type GroupId,
  type ReviewAbout,
  type Session,
} from '@repo/domain'
import { useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FieldHelp } from '@/components/ui/field'
import { useAttendances, useMyReviews, usePlayers, useViewer } from '@/lib/data'
import { dayAbout, reviewSubjects, useRefusalWith } from './eligibility'
import { reviewSheet } from './lazy-review-sheet'

/** After a pelada: the quickest moment to review, while the game is fresh. */
export function SessionReviewsCard({
  session,
  play,
}: {
  session: Session
  /** The day's games as its screen holds them (`useSessionPlay`). */
  play: Parameters<typeof dayAbout>[2]
}) {
  const about = useMemo<ReviewAbout>(
    () => ({ kind: 'session', sessionId: session.id }),
    [session.id],
  )
  const attendances = useAttendances(session.id)
  const history = useMemo(() => dayAbout(session, attendances, play), [attendances, play, session])
  return (
    <ReviewsCard
      groupId={session.groupId}
      about={about}
      history={history}
      allDone="review.session.allDone"
    />
  )
}

/** The same card about anything a review may be about. */
export function ReviewsCard({
  groupId,
  about,
  history,
  allDone,
  empty,
}: {
  groupId: GroupId
  about: ReviewAbout
  /** What the card is about, as its screen holds it: `dayAbout` for a pelada, `championshipAbout` for a championship. */
  history: AboutHistory
  allDone: 'review.session.allDone' | 'review.game.allDone' | 'review.competition.allDone'
  /** Said while there is nobody to review, where the card keeps its place. Absent: no card then. */
  empty?: ReactNode
}) {
  const intl = useIntl()
  const viewer = useViewer()
  const players = usePlayers(reviewSubjects(groupId, about))
  const refusal = useRefusalWith(groupId, history)
  const mine = useMyReviews(groupId, viewer.playerId)
  const [open, setOpen] = useState(false)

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

  const heading = (
    <div className="flex items-center gap-1">
      <h2 className="font-semibold">
        <FormattedMessage id="review.session.title" />
      </h2>
      <FieldHelp
        label={intl.formatMessage({ id: 'review.session.title' })}
        help={intl.formatMessage({ id: 'review.session.body' })}
      />
    </div>
  )
  if (candidates.length === 0) {
    return empty === undefined ? null : (
      <Card className="flex flex-col gap-3" data-testid="session-reviews">
        {heading}
        <p className="text-sm text-text-muted">{empty}</p>
      </Card>
    )
  }
  const done = candidates.length - pending.length

  return (
    <Card className="flex flex-col gap-3" data-testid="session-reviews">
      {heading}
      {pending.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id={allDone} />
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm tabular-nums">
          <FormattedMessage
            id="review.session.progress"
            values={{ done, total: candidates.length }}
          />
        </span>
        <Button
          className="max-sm:w-full"
          onClick={() => {
            setOpen(true)
          }}
          {...reviewSheet.intent}
          data-testid="session-reviews-open"
        >
          <FormattedMessage id="review.session.start" />
        </Button>
      </div>
      <reviewSheet.Sheet
        open={open}
        onOpenChange={setOpen}
        groupId={groupId}
        playerIds={candidates}
        about={about}
      />
    </Card>
  )
}
