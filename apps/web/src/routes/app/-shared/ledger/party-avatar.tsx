import { type Party, type Player, type PlayerId } from '@repo/domain'
import { PiggyBank } from 'lucide-react'
import { PlayerAvatar } from '../player-avatar'

/**
 * A party's picture in a picker: the player's avatar, or the caixa's mark.
 * Decorative: the option's label names the party.
 */
export function PartyAvatar({
  party,
  players,
}: {
  party: Party
  players: ReadonlyMap<PlayerId, Player>
}) {
  if (party === 'pot') {
    return (
      <span className="flex size-8 items-center justify-center rounded-full bg-surface-muted text-text-muted">
        <PiggyBank aria-hidden="true" className="size-4" />
      </span>
    )
  }
  const player = players.get(party)
  return player === undefined ? null : <PlayerAvatar player={player} size="sm" zoomable={false} />
}
