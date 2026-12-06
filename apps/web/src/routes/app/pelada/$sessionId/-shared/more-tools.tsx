import { placeCourts, sessionPlaces, type Session } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { CornerUpLeft, Ellipsis, Gauge, ListChecks, MapPin, Settings, Star } from 'lucide-react'
import { Suspense, useState } from 'react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem, MenuLink, MenuSeparator } from '@/components/ui/menu'
import { Sheet } from '@/components/ui/sheet'
import { useRoster, useVenues } from '@/lib/data'
import { useOpenSide } from '../../../-shared/player-peek'
import { type Squad } from '../../../-shared/use-squad'
import { useOpenParticipants } from './presence/participants-side'
import { openReview } from './review/session-review'
import { useHeaderReview, useReviewable } from './review/use-session-review'
import { LevelCard, useLevel } from './session-level'

/**
 * Where a narrow header (a phone, or a column beside a panel) keeps the day's
 * tools, so the header stays one row with the title, sharing and this menu
 * (C10.3, C12.24): its settings, the data assistant, who comes, where, how
 * strong the confirmed players are, and the way back to the group, apart
 * under a line because it leaves the pelada. Each item says in words what its
 * icon says at a glance on a wider header.
 */
export function MoreTools({
  session,
  organizer,
  manages,
  squad,
  member,
  onSettings,
  onPlaces,
  className,
}: {
  session: Session
  /** May change the day's settings (a called-off day still has them: deleting it is there). */
  organizer: boolean
  /** May change how the day is played: not on a called-off day. */
  manages: boolean
  /** The screen's squad, for the level; only the group's people see it. */
  squad: Squad | undefined
  /** One of the group's people: they have a group to go back to. */
  member: boolean
  /** Opens the pelada's settings. */
  onSettings: () => void
  /** Opens the pelada's settings at its places. */
  onPlaces: () => void
  className?: string
}) {
  const intl = useIntl()
  const [levelOpen, setLevelOpen] = useState(false)
  return (
    <>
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
        {organizer ? (
          <MenuItem
            testId="hub-tools-settings"
            icon={<Settings className="size-4" />}
            onSelect={onSettings}
          >
            {intl.formatMessage({ id: 'rules.title' })}
          </MenuItem>
        ) : null}
        {/* Its own reads never hold back the menu. */}
        {organizer ? (
          <Suspense fallback={null}>
            <ReviewItem session={session} />
          </Suspense>
        ) : null}
        <ParticipantsItem session={session} />
        {manages ? <PlacesItem session={session} onPlaces={onPlaces} /> : null}
        {squad !== undefined && member ? (
          <LevelItem
            squad={squad}
            onOpen={() => {
              setLevelOpen(true)
            }}
          />
        ) : null}
        {member ? (
          <>
            <MenuSeparator />
            <MenuLink
              testId="hub-tools-group"
              icon={<CornerUpLeft className="size-4" />}
              link={<Link to="/app/grupo/$groupId" params={{ groupId: session.groupId }} />}
            >
              {intl.formatMessage({ id: 'hub.group.back' })}
            </MenuLink>
          </>
        ) : null}
      </Menu>
      {squad !== undefined && member ? (
        <Sheet
          open={levelOpen}
          onOpenChange={setLevelOpen}
          title={intl.formatMessage({ id: 'session.level' })}
          labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
          testId="session-level-sheet"
        >
          <LevelCard squad={squad} />
        </Sheet>
      ) : null}
    </>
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

function LevelItem({ squad, onOpen }: { squad: Squad; onOpen: () => void }) {
  const intl = useIntl()
  const { shown } = useLevel(squad)
  return (
    <MenuItem testId="hub-tools-level" icon={<Star className="size-4" />} onSelect={onOpen}>
      {intl.formatMessage({ id: 'session.level.open' }, { level: shown })}
    </MenuItem>
  )
}
