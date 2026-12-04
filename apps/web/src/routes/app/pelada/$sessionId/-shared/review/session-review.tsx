import { type Session, type SessionId } from '@repo/domain'
import { Suspense } from 'react'
import { onDemand } from '@/lib/on-demand'
import { useOpenSide, type OpenSide } from '../../../../-shared/player-peek'
import { ReviewButton } from '../../../../-shared/review/review-button'
import { useHeaderReview, useReviewable } from './use-session-review'

const side = onDemand(() => import('./review-side').then((module) => module.ReviewSide))
const ReviewSide = side.Component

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
  const review = useHeaderReview(session)
  return (
    <ReviewButton
      review={review}
      onIntent={side.preload}
      onOpen={() => {
        openReview(openSide, session.id)
      }}
    />
  )
}

function openReview(openSide: OpenSide, sessionId: SessionId): void {
  openSide(`review-${sessionId}`, (close) => (
    <Suspense fallback={null}>
      <ReviewSide sessionId={sessionId} openSide={openSide} onClose={close} />
    </Suspense>
  ))
}
