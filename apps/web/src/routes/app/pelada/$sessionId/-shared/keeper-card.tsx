import { displayName, type PlayerId, type Session } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Hand } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { usePlayers } from '@/lib/data'
import { PlayerLink } from '../../../-shared/player-peek'
import { useKeeperCalls } from './use-keeper-calls'

/**
 * The goalkeeper on the session's overview: who is booked, or how the offer
 * stands, and the way into the goalkeeper page. Shown to organizers while the
 * day is ahead, and to anyone once someone is booked or asked.
 */
export function KeeperCard({
  session,
  manages,
  viewerId,
}: {
  session: Session
  manages: boolean
  viewerId: PlayerId
}) {
  const intl = useIntl()
  const calls = useKeeperCalls(session.id)
  const players = usePlayers()
  const live = calls.filter((call) => call.status !== 'closed')
  const booked = calls.flatMap((call) =>
    call.applications.filter((row) => row.status === 'accepted').map((row) => row.playerId),
  )
  const waiting = live.reduce(
    (sum, call) => sum + call.applications.filter((row) => row.status === 'pending').length,
    0,
  )
  const mine = calls.some((call) => call.applications.some((row) => row.playerId === viewerId))
  const ahead = session.status === 'scheduled'
  if (!(manages && ahead) && booked.length === 0 && !mine) return null

  const names = intl.formatList(
    booked.flatMap((id) => {
      const player = players.get(id)
      return player === undefined
        ? []
        : [
            <PlayerLink key={id} playerId={id} className="underline-offset-4 hover:underline">
              {displayName(player)}
            </PlayerLink>,
          ]
    }),
    { type: 'conjunction' },
  )

  return (
    <Card className="flex items-center gap-3" data-testid="keeper-card">
      <Hand aria-hidden="true" className="size-6 shrink-0 text-text-muted" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          <FormattedMessage id="hire.card.title" />
        </p>
        <p className="text-sm text-text-muted">
          {booked.length > 0 ? (
            <FormattedMessage id="hire.card.booked" values={{ names }} />
          ) : live.length > 0 ? (
            <FormattedMessage id="hire.card.open" values={{ waiting }} />
          ) : (
            <FormattedMessage id="hire.card.none" />
          )}
        </p>
      </div>
      <Link
        to="/app/pelada/$sessionId/goleiro"
        params={{ sessionId: session.id }}
        className={buttonClass({
          variant: manages && live.length === 0 && booked.length === 0 ? 'primary' : 'secondary',
          size: 'sm',
        })}
        data-testid="keeper-card-open"
      >
        <FormattedMessage
          id={
            manages && live.length === 0 && booked.length === 0
              ? 'hire.card.hire'
              : manages && waiting > 0
                ? 'hire.card.review'
                : 'hire.card.see'
          }
        />
      </Link>
    </Card>
  )
}
