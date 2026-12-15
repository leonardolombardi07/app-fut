import { type Session, type SessionId } from '@repo/domain'
import { Suspense } from 'react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { onDemand } from '@/lib/on-demand'
import { useOpenSide, type OpenSide } from '../../../../-shared/player-peek'
import { ReviewButton } from '../../../../-shared/review/review-button'
import { SideLoading } from '../../../../-shared/side-view'
import { useHeaderReview, useReviewable } from './use-session-review'

const side = onDemand(() => import('./review-side').then((module) => module.ReviewSide))
const ReviewSide = side.Component

/*
 * The data assistant: an icon in the header rather than a card, so it is on
 * every area without pushing the page down. The same list closes the day on
 * the board (`WrapStep`).
 */

/** The header's way in; draws nothing until the pelada has begun or its time has passed. */
export function SessionReview({ session, className }: { session: Session; className?: string }) {
  const openSide = useOpenSide()
  const { reviewable } = useReviewable(session)
  if (openSide === undefined || !reviewable) return null
  return (
    /* Its own reads must never hold back the header. */
    <Suspense fallback={<span aria-hidden="true" className={cn('size-11 shrink-0', className)} />}>
      <Trigger session={session} openSide={openSide} className={className} />
    </Suspense>
  )
}

function Trigger({
  session,
  openSide,
  className,
}: {
  session: Session
  openSide: OpenSide
  className: string | undefined
}) {
  const review = useHeaderReview(session)
  return (
    <ReviewButton
      review={review}
      {...(className === undefined ? {} : { className })}
      onIntent={side.preload}
      onOpen={() => {
        openReview(openSide, session.id)
      }}
    />
  )
}

/** Opens the assistant's list beside the screen; also the header's overflow menu's way in. */
export function openReview(openSide: OpenSide, sessionId: SessionId): void {
  openSide(`review-${sessionId}`, (close) => (
    /* Its frame opens at once; the list comes with its code. */
    <Suspense fallback={<ReviewLoading onClose={close} />}>
      <ReviewSide sessionId={sessionId} openSide={openSide} onClose={close} />
    </Suspense>
  ))
}

function ReviewLoading({ onClose }: { onClose: () => void }) {
  const intl = useIntl()
  return <SideLoading title={intl.formatMessage({ id: 'dataReview.title' })} onClose={onClose} />
}
