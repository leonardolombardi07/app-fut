import {
  type Attendance,
  type Membership,
  type Player,
  type PlayerId,
  type Roster,
  type Session,
  type SessionId,
} from '@repo/domain'
import { ChevronRight } from 'lucide-react'
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/empty-state'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import {
  useMemberships,
  usePlayers,
  useRoster,
  useSession,
  useStanding,
  useViewer,
} from '@/lib/data'
import { PlayerRow } from '../../../../-shared/player-row'
import { Section } from '../../../../-shared/screen'
import { SideView } from '../../../../-shared/side-view'
import { Unanswered } from './unanswered'
import { PlayerAvatar } from '../../../../-shared/player-avatar'

const shownFaces = 5

/**
 * The way into the list of who is going: a few faces and one line of text.
 * The list itself opens beside the screen, so the overview keeps its room for the day.
 */
export function PresenceButton({
  roster,
  players,
  label,
  unanswered,
  className,
  onOpen,
}: {
  roster: Roster
  players: Map<PlayerId, Player>
  /** What the button says, e.g. how many confirmed. */
  label: string
  /** How many of the group have not answered; shown to organizers before the day. */
  unanswered?: number | undefined
  className?: string
  onOpen: () => void
}) {
  const faces = roster.confirmed.flatMap((attendance) => {
    const player = players.get(attendance.playerId)
    return player ? [player] : []
  })
  return (
    <button
      type="button"
      data-testid="presence-open"
      onClick={onOpen}
      className={cn(
        'flex min-h-11 min-w-0 cursor-pointer items-center gap-3 rounded-xl border border-border px-3 py-2 text-left hover:bg-surface-muted',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action',
        className,
      )}
    >
      {faces.length === 0 ? null : (
        <span className="flex shrink-0 -space-x-2">
          {faces.slice(0, shownFaces).map((player) => (
            <PlayerAvatar key={player.id} size="sm" player={player} zoomable={false} />
          ))}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 text-sm">
        <span className="font-semibold">{label}</span>
        {unanswered === undefined || unanswered === 0 ? null : (
          <span className="text-text-muted">
            <FormattedMessage id="session.presence.unanswered" values={{ count: unanswered }} />
          </span>
        )}
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
    </button>
  )
}

function RosterList({
  title,
  attendances,
  players,
  guests,
  numbered,
}: {
  title: string
  attendances: Attendance[]
  players: Map<PlayerId, Player>
  guests: Set<PlayerId>
  numbered: boolean
}) {
  const intl = useIntl()
  if (attendances.length === 0) return null
  return (
    <Section
      title={intl.formatMessage(
        { id: 'session.roster.titleCount' },
        { title, count: attendances.length },
      )}
    >
      <ol className="divide-y divide-border">
        {attendances.map((attendance, index) => {
          const player = players.get(attendance.playerId)
          if (!player) return null
          return (
            <PlayerRow
              key={attendance.id}
              player={player}
              detail={<FormattedMessage id={`position.${player.position}`} />}
              {...(numbered
                ? {
                    leading: (
                      <span className="w-5 text-center text-sm text-text-muted">{index + 1}</span>
                    ),
                  }
                : {})}
              {...(guests.has(player.id)
                ? {
                    trailing: (
                      <Badge>
                        <FormattedMessage id="role.guest" />
                      </Badge>
                    ),
                  }
                : {})}
            />
          )
        })}
      </ol>
    </Section>
  )
}

/** "20 de 20 confirmados", or the count alone when the day has no cap. */
function progressOf(intl: IntlShape, session: Session, roster: Roster): string {
  return session.capacity === undefined
    ? intl.formatMessage({ id: 'session.progress.open' }, { confirmed: roster.confirmed.length })
    : intl.formatMessage(
        { id: 'session.progress' },
        { confirmed: roster.confirmed.length, capacity: session.capacity },
      )
}

/**
 * Who is going, who waits and who is out; an organizer also sees who has not
 * answered and can confirm them there. Two columns once its box has room and
 * there is something to put in the second: the box, not the window, since a
 * side column on a wide screen is as narrow as a phone.
 */
function PresenceBody({
  session,
  roster,
  players,
  memberships,
  unanswered,
}: {
  session: Session
  roster: Roster
  players: Map<PlayerId, Player>
  memberships: Membership[]
  unanswered: number | undefined
}) {
  const intl = useIntl()
  const guests = new Set(
    memberships.filter((membership) => membership.role === 'guest').map((m) => m.playerId),
  )
  const empty = roster.confirmed.length + roster.waitlist.length + roster.out.length === 0
  const others = roster.waitlist.length + roster.out.length + (unanswered ?? 0) > 0
  const two = others && roster.confirmed.length > 0
  return (
    <div className="@container">
      <div
        className={cn('grid grid-cols-1 items-start gap-6', two && '@2xl:grid-cols-2')}
        data-testid="presence"
      >
        {empty ? (
          <EmptyState
            title={intl.formatMessage({ id: 'session.roster.empty' })}
            description={intl.formatMessage({ id: 'session.roster.emptyHint' })}
          />
        ) : null}
        <RosterList
          title={intl.formatMessage({ id: 'session.roster.confirmed' })}
          attendances={roster.confirmed}
          players={players}
          guests={guests}
          numbered
        />
        {others ? (
          /* In one column, who an organizer still has to chase comes before the long list of who is in. */
          <div
            className={cn(
              'flex min-w-0 flex-col gap-6',
              unanswered !== undefined && unanswered > 0 && '@max-2xl:order-first',
            )}
          >
            {unanswered === undefined ? null : (
              <Unanswered
                session={session}
                roster={roster}
                memberships={memberships}
                players={players}
              />
            )}
            <RosterList
              title={intl.formatMessage({ id: 'session.roster.waitlist' })}
              attendances={roster.waitlist}
              players={players}
              guests={guests}
              numbered
            />
            <RosterList
              title={intl.formatMessage({ id: 'session.roster.out' })}
              attendances={roster.out}
              players={players}
              guests={guests}
              numbered={false}
            />
          </div>
        ) : null}
      </div>
    </div>
  )
}

/**
 * The list of who is going in a sheet over the screen, for a screen that owns
 * the window (the board), where a column beside it would be hidden.
 */
export function PresenceSheet({
  open,
  onOpenChange,
  session,
  roster,
  players,
  memberships,
  unanswered,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  session: Session
  roster: Roster
  players: Map<PlayerId, Player>
  memberships: Membership[]
  /** How many have not answered, when the viewer may confirm them; otherwise undefined. */
  unanswered: number | undefined
}) {
  const intl = useIntl()
  const two =
    roster.confirmed.length > 0 &&
    roster.waitlist.length + roster.out.length + (unanswered ?? 0) > 0
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'session.presence.title' })}
      description={progressOf(intl, session, roster)}
      size={two ? 'wide' : 'base'}
    >
      <PresenceBody
        session={session}
        roster={roster}
        players={players}
        memberships={memberships}
        unanswered={unanswered}
      />
    </Sheet>
  )
}

/**
 * The list of who is going beside the screen, opened with `useOpenSide`: the
 * overview stays usable while it is open, and on a phone it is a sheet. It
 * reads the day itself, so confirming someone here shows at once.
 */
export function PresenceSide({
  sessionId,
  onClose,
}: {
  sessionId: SessionId
  onClose: () => void
}) {
  const session = useSession(sessionId)
  if (session === undefined) return null
  return <OpenPresenceSide session={session} onClose={onClose} />
}

function OpenPresenceSide({ session, onClose }: { session: Session; onClose: () => void }) {
  const intl = useIntl()
  const viewer = useViewer()
  const { can } = useStanding(session.groupId, viewer.playerId)
  const roster = useRoster(session.id, session.capacity)
  const players = usePlayers()
  const memberships = useMemberships(session.groupId)
  /* Only an organizer can confirm for someone, and only while answers are open. */
  const confirms = can('session.manage') && session.status === 'scheduled'
  return (
    <SideView
      title={intl.formatMessage({ id: 'session.presence.title' })}
      kicker={progressOf(intl, session, roster)}
      onClose={onClose}
      testId="presence-side"
    >
      <PresenceBody
        session={session}
        roster={roster}
        players={players}
        memberships={memberships}
        unanswered={confirms ? unansweredCount(roster, memberships) : undefined}
      />
    </SideView>
  )
}

/** How many of the group have said nothing yet. */
export function unansweredCount(roster: Roster, memberships: readonly Membership[]): number {
  const answered = new Set(
    [...roster.confirmed, ...roster.waitlist, ...roster.out].map((row) => row.playerId),
  )
  return memberships.filter((membership) => !answered.has(membership.playerId)).length
}

/**
 * The same list of who is going, opened from elsewhere than the overview
 * (the board's people waiting): it reads what it needs itself.
 */
export function ParticipantsSheet({
  open,
  onOpenChange,
  session,
  roster,
  manages,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  session: Session
  roster: Roster
  /** Whether the viewer may confirm someone who has not answered. */
  manages: boolean
}) {
  const players = usePlayers()
  const memberships = useMemberships(session.groupId)
  const ahead = session.status === 'scheduled'
  return (
    <PresenceSheet
      open={open}
      onOpenChange={onOpenChange}
      session={session}
      roster={roster}
      players={players}
      memberships={memberships}
      unanswered={manages && ahead ? unansweredCount(roster, memberships) : undefined}
    />
  )
}
