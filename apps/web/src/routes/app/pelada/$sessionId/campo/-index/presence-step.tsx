import { displayName, type Player, type PlayerId, type Roster } from '@repo/domain'
import { Check, X } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { markPresence } from '@/lib/data'
import { cn } from '@/lib/cn'
import { buzz } from '../../../../-shared/match/buzz'
import { PlayerAvatar } from '../../../../-shared/player-avatar'

/**
 * Step 1. The confirmed list is the present list by default; the admin fixes it
 * in one quick pass by tapping only who did not show up.
 */
export function PresenceStep({
  roster,
  players,
  onNext,
}: {
  roster: Roster
  players: Map<PlayerId, Player>
  onNext: () => void
}) {
  const intl = useIntl()
  const present = roster.confirmed.filter((attendance) => attendance.present !== false).length

  if (roster.confirmed.length === 0) {
    return (
      <EmptyState
        title={intl.formatMessage({ id: 'presence.empty' })}
        description={intl.formatMessage({ id: 'presence.empty.where' })}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="font-display text-4xl leading-none uppercase">
          <FormattedMessage id="presence.title" />
        </h2>
        <p className="mt-1 text-text-muted">
          <FormattedMessage id="presence.hint" />
        </p>
      </div>
      <p role="status" className="text-xl font-semibold" data-testid="presence-count">
        <FormattedMessage
          id="presence.count"
          values={{ present, total: roster.confirmed.length }}
        />
      </p>
      <ul className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-4">
        {roster.confirmed.map((attendance) => {
          const player = players.get(attendance.playerId)
          if (!player) return null
          const here = attendance.present !== false
          const state = intl.formatMessage({ id: here ? 'presence.present' : 'presence.absent' })
          return (
            <li key={attendance.id}>
              <button
                type="button"
                aria-pressed={here}
                data-testid={`presence-${player.id}`}
                onClick={() => {
                  buzz()
                  markPresence({ attendanceId: attendance.id, present: !here })
                }}
                className={cn(
                  'flex min-h-16 w-full items-center gap-2 rounded-2xl border-2 px-3 text-left transition-transform active:scale-95',
                  here ? 'border-text' : 'border-dashed border-border text-text-muted',
                )}
              >
                <PlayerAvatar player={player} size="sm" zoomable={false} />
                <span className="min-w-0 flex-1 truncate font-semibold">{displayName(player)}</span>
                <span className="sr-only">{state}</span>
                {here ? (
                  <Check aria-hidden="true" className="size-5 shrink-0" />
                ) : (
                  <X aria-hidden="true" className="size-5 shrink-0" />
                )}
              </button>
            </li>
          )
        })}
      </ul>
      <Button size="court" fullWidth onClick={onNext} data-testid="presence-next">
        <FormattedMessage id="presence.next" />
      </Button>
    </div>
  )
}
