import { displayName, type DayLeader, type Player, type PlayerId } from '@repo/domain'
import { ChevronDown } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { dot } from '@/lib/punctuation'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { PlayerLink } from '../../../../-shared/player-peek'

/** Faces shown in the stack of a long tie before the count says the rest. */
const shownFaces = 4

/** Ties up to this many are named in full; longer ones fold into a stack. */
const namedInFull = 2

const nameLink = 'underline-offset-4 hover:underline'

/**
 * A line of the resenha's card that names who leads it: top scorer, most
 * games. One name reads as a sentence, "Danon · 6 jogos". A tie keeps the
 * value on the label's line, aligned like every other value, and puts the
 * people under it: a couple by name, more as a stack of faces with a count
 * that opens the whole list in place, so a long tie never wraps into a
 * paragraph.
 */
export function LeaderFact({
  label,
  testId,
  leader,
  players,
  children,
}: {
  label: ReactNode
  testId: string
  leader: DayLeader
  players: ReadonlyMap<PlayerId, Player>
  /** The value they lead with, e.g. "6 jogos". */
  children: ReactNode
}) {
  const people = leader.playerIds.flatMap((playerId) => {
    const player = players.get(playerId)
    return player ? [player] : []
  })
  const [first] = people

  if (people.length <= 1) {
    return (
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 py-2" data-testid={testId}>
        <dt className="text-sm text-on-stage-muted">{label}</dt>
        <dd className="ml-auto min-w-0 text-right font-semibold">
          {first ? (
            <PlayerLink playerId={first.id} className={nameLink}>
              {displayName(first)}
            </PlayerLink>
          ) : null}
          {dot}
          {children}
        </dd>
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2" data-testid={testId}>
      <dt className="min-w-0 flex-1 text-sm text-on-stage-muted">{label}</dt>
      <dd className="shrink-0 text-right font-semibold">{children}</dd>
      <dd className="@container w-full">
        {people.length <= namedInFull ? (
          <ul className="flex flex-wrap justify-end gap-x-4 gap-y-1">
            {people.map((player) => (
              <Person key={player.id} player={player} />
            ))}
          </ul>
        ) : (
          <Folded people={people} testId={testId} />
        )}
      </dd>
    </div>
  )
}

/** A long tie: a stack of faces and a count, opening every name in place. */
function Folded({ people, testId }: { people: readonly Player[]; testId: string }) {
  const intl = useIntl()
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [first] = people
  if (first === undefined) return null
  return (
    <div className="flex flex-col items-end">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        data-testid={`${testId}-more`}
        onClick={() => {
          setOpen(!open)
        }}
        className={cn(
          '-mr-2 flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-xl px-2 font-semibold hover:bg-stage-raised',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt',
        )}
      >
        <span aria-hidden="true" className="flex shrink-0 -space-x-2">
          {people.slice(0, shownFaces).map((player) => (
            <PlayerAvatar key={player.id} size="sm" player={player} zoomable={false} />
          ))}
        </span>
        <span className="min-w-0 truncate">
          {intl.formatMessage(
            { id: 'recap.names.summary' },
            { name: displayName(first), count: people.length - 1 },
          )}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn('size-4 shrink-0 transition-transform', open && 'rotate-180')}
        />
      </button>
      {open ? (
        <ul
          id={listId}
          className="mt-1 grid w-full grid-cols-1 gap-x-4 @sm:grid-cols-2"
          data-testid={`${testId}-list`}
        >
          {people.map((player) => (
            <Person key={player.id} player={player} />
          ))}
        </ul>
      ) : null}
    </div>
  )
}

function Person({ player }: { player: Player }) {
  return (
    <li className="flex min-h-11 min-w-0 items-center gap-2">
      <PlayerAvatar size="sm" player={player} />
      <PlayerLink playerId={player.id} className={cn('min-w-0 truncate font-semibold', nameLink)}>
        {displayName(player)}
      </PlayerLink>
    </li>
  )
}
