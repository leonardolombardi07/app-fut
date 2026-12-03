import {
  type Attendance,
  type Membership,
  type Player,
  type PlayerId,
  type Roster,
  type Session,
} from '@repo/domain'
import { ChevronRight } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/empty-state'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { useMemberships, usePlayers } from '@/lib/data'
import { PlayerRow } from '../../../../-shared/player-row'
import { Section } from '../../../../-shared/screen'
import { Unanswered } from './unanswered'
import { PlayerAvatar } from '../../../../-shared/player-avatar'

const shownFaces = 5

/**
 * The way into the list of who is going: a few faces and one line of text.
 * The list itself lives in a sheet, so the overview keeps its room for the day.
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

/**
 * Who is going, who waits and who is out; an organizer also sees who has not
 * answered and can confirm them there. Two columns once there is room and
 * something to put in the second.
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
  const guests = new Set(
    memberships.filter((membership) => membership.role === 'guest').map((m) => m.playerId),
  )
  const empty = roster.confirmed.length + roster.waitlist.length + roster.out.length === 0
  const others = roster.waitlist.length + roster.out.length + (unanswered ?? 0) > 0
  const two = others && roster.confirmed.length > 0
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'session.presence.title' })}
      description={
        session.capacity === undefined
          ? intl.formatMessage(
              { id: 'session.progress.open' },
              { confirmed: roster.confirmed.length },
            )
          : intl.formatMessage(
              { id: 'session.progress' },
              { confirmed: roster.confirmed.length, capacity: session.capacity },
            )
      }
      size={two ? 'wide' : 'base'}
    >
      <div
        className={cn('grid grid-cols-1 items-start gap-6', two && 'md:grid-cols-2')}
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
          /* On a phone, who an organizer still has to chase comes before the long list of who is in. */
          <div
            className={cn(
              'flex min-w-0 flex-col gap-6',
              unanswered !== undefined && unanswered > 0 && 'max-md:order-first',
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
    </Sheet>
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
