import { placeCourts, sessionPlaces, type Session } from '@repo/domain'
import { Ellipsis, Gauge, ListChecks, MapPin } from 'lucide-react'
import { Suspense } from 'react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem } from '@/components/ui/menu'
import { useRoster, useVenues } from '@/lib/data'
import { useOpenSide } from '../../../-shared/player-peek'
import { useOpenParticipants } from './presence/participants-side'
import { openReview } from './review/session-review'
import { useHeaderReview, useReviewable } from './review/use-session-review'

/**
 * Where a narrow header (a phone, or a column beside a panel) keeps the
 * organizer's less used tools, so the title keeps its room on the one row it
 * shares with them (C10.3): the data assistant, who comes and where. Each
 * item says in words what its icon says at a glance on a wider header.
 */
export function MoreTools({
  session,
  onPlaces,
  className,
}: {
  session: Session
  /** Opens the pelada's settings at its places. */
  onPlaces: () => void
  className?: string
}) {
  const intl = useIntl()
  return (
    <Menu
      trigger={
        <IconButton
          label={intl.formatMessage({ id: 'hub.tools.more' })}
          data-testid="hub-tools-more"
          {...(className === undefined ? {} : { className })}
        >
          <Ellipsis aria-hidden="true" />
        </IconButton>
      }
    >
      {/* Its own reads never hold back the menu. */}
      <Suspense fallback={null}>
        <ReviewItem session={session} />
      </Suspense>
      <ParticipantsItem session={session} />
      <PlacesItem session={session} onPlaces={onPlaces} />
    </Menu>
  )
}

function ReviewItem({ session }: { session: Session }) {
  const intl = useIntl()
  const openSide = useOpenSide()
  const { reviewable } = useReviewable(session)
  const review = useHeaderReview(session)
  if (openSide === undefined || !reviewable) return null
  return (
    <MenuItem
      testId="hub-tools-review"
      icon={<Gauge className="size-4" />}
      onSelect={() => {
        openReview(openSide, session.id)
      }}
    >
      {intl.formatMessage(
        { id: 'dataReview.open' },
        { score: review.score === null ? 'none' : String(review.score), count: review.count },
      )}
    </MenuItem>
  )
}

function ParticipantsItem({ session }: { session: Session }) {
  const intl = useIntl()
  const roster = useRoster(session.id, session.capacity)
  const open = useOpenParticipants(session.id)
  if (open === undefined) return null
  return (
    <MenuItem
      testId="hub-tools-participants"
      icon={<ListChecks className="size-4" />}
      onSelect={open}
    >
      {intl.formatMessage({ id: 'participants.open' }, { count: roster.confirmed.length })}
    </MenuItem>
  )
}

function PlacesItem({ session, onPlaces }: { session: Session; onPlaces: () => void }) {
  const intl = useIntl()
  const venues = useVenues()
  const listed = placeCourts(venues, sessionPlaces(session))
  const courts = listed.reduce((sum, row) => sum + row.courts.length, 0)
  return (
    <MenuItem testId="hub-tools-places" icon={<MapPin className="size-4" />} onSelect={onPlaces}>
      {listed.length > 1
        ? intl.formatMessage({ id: 'places.open.count' }, { venues: listed.length, courts })
        : intl.formatMessage({ id: 'places.open' })}
    </MenuItem>
  )
}
