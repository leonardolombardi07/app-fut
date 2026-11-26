import { fullName, displayName, initials, type Player } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { Avatar } from '@/components/ui/avatar'

type PlayerRowProps = {
  player: Player
  /** Secondary line under the name, e.g. position or billing. */
  detail?: ReactNode
  /** Right-aligned content: a badge, an amount, a button. */
  trailing?: ReactNode
  /** Small marker before the avatar, e.g. a waitlist position. */
  leading?: ReactNode
  /** When false the name is plain text; outsiders must not reach profiles. */
  linked?: boolean
}

/** One person in a list. The name links to the profile unless `linked` is false. */
export function PlayerRow({ player, detail, trailing, leading, linked = true }: PlayerRowProps) {
  const name = displayName(player)
  return (
    <li className="flex min-h-14 items-center gap-3 py-2">
      {leading}
      <Avatar initials={initials(fullName(player))} />
      <div className="min-w-0 flex-1">
        {linked ? (
          <Link
            to="/app/jogador/$playerId"
            params={{ playerId: player.id }}
            className="block truncate font-semibold underline-offset-4 hover:underline"
          >
            {name}
          </Link>
        ) : (
          <p className="truncate font-semibold">{name}</p>
        )}
        {detail === undefined ? null : <p className="truncate text-sm text-text-muted">{detail}</p>}
      </div>
      {trailing}
    </li>
  )
}
