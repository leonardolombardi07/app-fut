import { type Player, type PlayerId } from '@repo/domain'
import { cn } from '@/lib/cn'
import { PlayerAvatar } from '../player-avatar'

/**
 * Decorative, since the names beside them say who it is, and not zoomable:
 * the line is the target.
 */
export function Faces({
  ids,
  players,
  size = 'sm',
  className,
}: {
  ids: readonly PlayerId[]
  players: ReadonlyMap<PlayerId, Player>
  /** `sm` in dense lists and on phones; `base` where a line has room. */
  size?: 'sm' | 'base'
  className?: string
}) {
  const shown = ids.flatMap((id) => {
    const player = players.get(id)
    return player === undefined ? [] : [player]
  })
  if (shown.length === 0) return null
  return (
    <span aria-hidden="true" className={cn('flex shrink-0 -space-x-2', className)}>
      {shown.map((player) => (
        <PlayerAvatar
          key={player.id}
          player={player}
          size={size}
          zoomable={false}
          className="ring-2 ring-surface"
        />
      ))}
    </span>
  )
}
