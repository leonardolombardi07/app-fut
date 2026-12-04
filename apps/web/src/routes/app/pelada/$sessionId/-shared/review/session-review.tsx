import { type Session, type SessionId } from '@repo/domain'
import { Suspense } from 'react'
import { useIntl } from 'react-intl'
import { useRoster, useSession } from '@/lib/data'
import { useOpenSide, type OpenSide } from '../../../../-shared/player-peek'
import { ReviewButton } from '../../../../-shared/review/review-button'
import { ReviewSummary } from '../../../../-shared/review/review-summary'
import { SideView } from '../../../../-shared/side-view'
import { PresenceSide } from '../presence/presence'
import { useSessionDay } from '../use-session-day'
import { useSessionPlay } from '../use-session-play'
import { ReviewList } from './review-list'
import { useReviewable, useSessionReview } from './use-session-review'

/*
 * The data assistant of a pelada (C6.4), for its organizers. An icon in the
 * header rather than a card: it is there on every area of the pelada without
 * pushing the page down, its ring and count say at a glance whether anything
 * waits, and its list opens beside the screen, so the page it fixes stays in
 * view. The same list closes the day on the board (`WrapStep`).
 */

/** The header's way in; draws nothing until the pelada has begun or its time has passed. */
export function SessionReview({ session }: { session: Session }) {
  const openSide = useOpenSide()
  const { reviewable } = useReviewable(session)
  if (openSide === undefined || !reviewable) return null
  return (
    /* Its own reads must never hold back the header. */
    <Suspense fallback={<span aria-hidden="true" className="size-11 shrink-0" />}>
      <Trigger session={session} openSide={openSide} />
    </Suspense>
  )
}

function Trigger({ session, openSide }: { session: Session; openSide: OpenSide }) {
  const play = useSessionPlay(session.id)
  const roster = useRoster(session.id, session.capacity)
  const review = useSessionReview(session, play, roster)
  return (
    <ReviewButton
      review={review}
      onOpen={() => {
        openReview(openSide, session.id)
      }}
    />
  )
}

function openReview(openSide: OpenSide, sessionId: SessionId): void {
  openSide(`review-${sessionId}`, (close) => (
    <ReviewSide sessionId={sessionId} openSide={openSide} onClose={close} />
  ))
}

function ReviewSide({
  sessionId,
  openSide,
  onClose,
}: {
  sessionId: SessionId
  openSide: OpenSide
  onClose: () => void
}) {
  const session = useSession(sessionId)
  if (session === undefined) return null
  return <OpenReviewSide session={session} openSide={openSide} onClose={onClose} />
}

function OpenReviewSide({
  session,
  openSide,
  onClose,
}: {
  session: Session
  openSide: OpenSide
  onClose: () => void
}) {
  const intl = useIntl()
  const day = useSessionDay(session)
  const review = useSessionReview(session, day.play, day.roster)
  return (
    <SideView
      title={intl.formatMessage({ id: 'review.title' })}
      onClose={onClose}
      testId="review-side"
    >
      <div className="flex flex-col gap-5">
        <ReviewSummary review={review} lead={intl.formatMessage({ id: 'review.lead.session' })} />
        <ReviewList
          day={day}
          review={review}
          onPresence={() => {
            openSide(`presence-${session.id}`, (close) => (
              <PresenceSide sessionId={session.id} onClose={close} />
            ))
          }}
        />
      </div>
    </SideView>
  )
}
