import { type Session, type SessionId } from '@repo/domain'
import { useIntl } from 'react-intl'
import { useSession, useSessionTeams } from '@/lib/data'
import { TeamNamesProvider } from '@/lib/team-label'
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
  const teams = useSessionTeams(sessionId)
  if (session === undefined) return null
  /* Opened from the header, outside the day's numbering: it brings its own. */
  return (
    <TeamNamesProvider place={{ kind: 'session', teams }}>
      <OpenReviewSide session={session} openSide={openSide} onClose={onClose} />
    </TeamNamesProvider>
  )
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
