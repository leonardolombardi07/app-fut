import { type Session, type SessionId } from '@repo/domain'
import { useIntl } from 'react-intl'
import { useSession } from '@/lib/data'
import { type OpenSide } from '../../../../-shared/player-peek'
import { ReviewSummary } from '../../../../-shared/review/review-summary'
import { SideView } from '../../../../-shared/side-view'
import { ParticipantsSide } from '../presence/participants-side'
import { useSessionDay } from '../use-session-day'
import { ReviewList } from './review-list'
import { useSessionReview } from './use-session-review'

/** The assistant's list beside the screen. Loaded on demand: the header carries only the icon. */
export function ReviewSide({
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
      title={intl.formatMessage({ id: 'dataReview.title' })}
      onClose={onClose}
      testId="review-side"
    >
      <div className="flex flex-col gap-5">
        <ReviewSummary
          review={review}
          lead={intl.formatMessage({ id: 'dataReview.lead.session' })}
        />
        <ReviewList
          day={day}
          review={review}
          onPresence={() => {
            openSide(`participants:${session.id}`, (close) => (
              <ParticipantsSide sessionId={session.id} onClose={close} />
            ))
          }}
        />
      </div>
    </SideView>
  )
}
