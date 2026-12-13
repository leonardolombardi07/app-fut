import { placeCourts, sessionPlaces, type Session } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { CornerUpLeft, Ellipsis, Gauge, ListChecks, MapPin, Settings, Star } from 'lucide-react'
import { Suspense, useState, type RefObject } from 'react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem, MenuLink, MenuSeparator } from '@/components/ui/menu'
import { Sheet } from '@/components/ui/sheet'
import { useRoster, coreSubject, daySubject, useNamedVenues } from '@/lib/data'
import { foldedTools } from '../../../-shared/hub-fold'
import { useOpenSide } from '../../../-shared/player-peek'
import { KeptDayItem } from '../../../-shared/queue/kept-day'
import { Queue } from '../../../-shared/queue/queue-lazy'
import { type Squad } from '../../../-shared/use-squad'
import { useOpenParticipants } from './presence/participants-side'
import { openReview } from './review/session-review'
import { useHeaderReview, useReviewable } from './review/use-session-review'
import { LevelCard, useLevel, useLevelTitle } from '../../../-shared/hub-level'

/** The header's tools that may fold, by their `data-fold` (`foldAttribute`). */
export const sessionTools = [
  'settings',
  'review',
  'participants',
  'places',
  'level',
  'kept',
] as const
export type SessionTool = (typeof sessionTools)[number]

/**
 * Where a narrow header keeps the day's tools it has no room for, so it stays
 * one row: exactly those, read as it opens. The way back to the group sits
 * apart under a line because it leaves the pelada.
 */
export function MoreTools({
  session,
  organizer,
  manages,
  squad,
  member,
  tools,
  onSettings,
  onPlaces,
  className,
}: {
  session: Session
  /** A called-off day still has its settings: deleting it is there. */
  organizer: boolean
  /** Not on a called-off day. */
  manages: boolean
  /** Only the group's people see the level. */
  squad: Squad | undefined
  member: boolean
  /** The header's tools, to see which of them are folded now. */
  tools: RefObject<HTMLElement | null>
  onSettings: () => void
  onPlaces: () => void
  className?: string
}) {
  const intl = useIntl()
  const levelTitle = useLevelTitle('session')
  const [levelOpen, setLevelOpen] = useState(false)
  const [keptOpen, setKeptOpen] = useState(false)
  const [folded, setFolded] = useState<ReadonlySet<SessionTool>>(new Set(sessionTools))
  return (
    <>
      <Menu
        onOpenChange={(open) => {
          if (open) setFolded(foldedTools(tools.current, sessionTools))
        }}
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
        {organizer && folded.has('settings') ? (
          <MenuItem
            testId="hub-tools-settings"
            icon={<Settings className="size-4" />}
            onSelect={onSettings}
          >
            {intl.formatMessage({ id: 'rules.title' })}
          </MenuItem>
        ) : null}
        {/* Its own reads never hold back the menu. */}
        {organizer && folded.has('review') ? (
          <Suspense fallback={null}>
            <ReviewItem session={session} />
          </Suspense>
        ) : null}
        {folded.has('participants') ? <ParticipantsItem session={session} /> : null}
        {manages && folded.has('places') ? (
          <PlacesItem session={session} onPlaces={onPlaces} />
        ) : null}
        {squad !== undefined && member && folded.has('level') ? (
          <LevelItem
            squad={squad}
            onOpen={() => {
              setLevelOpen(true)
            }}
          />
        ) : null}
        {folded.has('kept') ? (
          <KeptDayItem
            sessionId={session.id}
            onOpen={() => {
              setKeptOpen(true)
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
      <Queue.Sheet open={keptOpen} onOpenChange={setKeptOpen} />
      {squad !== undefined && member ? (
        <Sheet
          open={levelOpen}
          onOpenChange={setLevelOpen}
          title={levelTitle}
          labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
          testId="session-level-sheet"
        >
          <LevelCard squad={squad} of="session" />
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
  const venues = useNamedVenues([daySubject(session.id), coreSubject(session.groupId)])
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
