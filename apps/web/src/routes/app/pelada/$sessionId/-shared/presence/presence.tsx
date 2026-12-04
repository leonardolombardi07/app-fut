import { type Membership, type Player, type PlayerId, type Roster } from '@repo/domain'
import { ChevronRight } from 'lucide-react'
import { FormattedMessage } from 'react-intl'
import { cn } from '@/lib/cn'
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

/** How many of the group have said nothing yet. */
export function unansweredCount(roster: Roster, memberships: readonly Membership[]): number {
  const answered = new Set(
    [...roster.confirmed, ...roster.waitlist, ...roster.out].map((row) => row.playerId),
  )
  return memberships.filter((membership) => !answered.has(membership.playerId)).length
}
