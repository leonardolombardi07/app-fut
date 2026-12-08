import { displayName, type Player } from '@repo/domain'
import { type ReactNode } from 'react'
import { PlayerAvatar } from './player-avatar'
import { PlayerLink } from './player-peek'

type PlayerRowProps = {
  player: Player
  detail?: ReactNode
  trailing?: ReactNode
  leading?: ReactNode
  /** Off for outsiders, who must not reach profiles. */
  linked?: boolean
}

export function PlayerRow({ player, detail, trailing, leading, linked = true }: PlayerRowProps) {
  const name = displayName(player)
  return (
    <li className="flex min-h-14 items-center gap-3 py-2">
      {leading}
      <PlayerAvatar player={player} />
      <div className="min-w-0 flex-1">
        {linked ? (
          <PlayerLink
            playerId={player.id}
            className="block truncate font-semibold underline-offset-4 hover:underline"
          >
            {name}
          </PlayerLink>
        ) : (
          <p className="truncate font-semibold">{name}</p>
        )}
        {detail === undefined ? null : <p className="truncate text-sm text-text-muted">{detail}</p>}
      </div>
      {trailing}
    </li>
  )
}
