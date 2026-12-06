import { type PlayerId, type Side, type TeamSheet } from '@repo/domain'
import { Plus } from 'lucide-react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { useTeamName } from '@/lib/team-label'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { nameOf, type Squad } from '../../../../-shared/use-squad'

/*
 * How tall a half is for the lines it draws, the goal included: as small as
 * it can be while every place keeps a face and a name (C12.31). Two of them
 * sit side by side on a 360px phone, each as wide as a column of the list.
 */
const heights = ['h-28', 'h-40', 'h-48', 'h-56', 'h-64', 'h-72'] as const

/** A place gets smaller as its line gets wider: five across must fit 150px. */
function placeSize(across: number): { avatar: string; name: string } {
  if (across >= 5) return { avatar: 'size-6', name: 'max-w-7' }
  if (across === 4) return { avatar: 'size-7', name: 'max-w-9' }
  return { avatar: 'size-8', name: 'max-w-12' }
}

/**
 * One side of the next match as a small half pitch: the goal at the bottom,
 * the formation's lines above it, each place a face with a first name under
 * it. Nobody is moved here: a tap on a player is the same "sai" as on the
 * list, and a tap on an open place lists who can take it. Moving people
 * between places stays in "Ajustar escalação".
 */
export function SidePitch({
  side,
  team,
  squad,
  entering,
  onLeave,
  onFill,
}: {
  side: Side
  team: TeamSheet
  squad: Squad
  /** Who comes in for this match: ringed. */
  entering: ReadonlySet<PlayerId>
  /** Absent: read-only. */
  onLeave: ((playerId: PlayerId) => void) | undefined
  onFill: (() => void) | undefined
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const { formation, slots } = team.lineup
  /* From the goal out: the goal alone, then each line of the formation. */
  const lines: (PlayerId | null)[][] = [[slots[0] ?? null]]
  let from = 1
  for (const count of formation) {
    lines.push(slots.slice(from, from + count))
    from += count
  }
  const height = heights[Math.min(lines.length, heights.length) - 1]
  const name = teamName(team)

  return (
    <div
      role="group"
      aria-label={intl.formatMessage({ id: 'nextMatch.pitch' }, { team: name })}
      data-testid={`next-pitch-${side}`}
      className={cn(
        'relative isolate flex min-w-0 flex-col-reverse justify-around overflow-hidden rounded-xl border-2 border-pitch-line bg-pitch py-1 text-on-pitch',
        height,
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/4 -z-10 h-1/5 w-1/2 border-2 border-b-0 border-pitch-line"
      />
      {lines.map((line, index) => {
        const size = placeSize(line.length)
        return (
          <div key={index} className="flex items-center justify-around gap-0.5 px-0.5">
            {line.map((id, place) => {
              if (id === null) {
                const open = (
                  <span
                    className={cn(
                      'flex items-center justify-center rounded-full border-2 border-dashed border-on-pitch',
                      size.avatar,
                    )}
                  >
                    {onFill ? <Plus aria-hidden="true" className="size-3" /> : null}
                  </span>
                )
                return onFill ? (
                  <button
                    key={`open-${place}`}
                    type="button"
                    data-testid={`next-pitch-place-${side}`}
                    aria-label={intl.formatMessage({ id: 'nextMatch.place.fill' }, { team: name })}
                    onClick={onFill}
                    className="flex min-w-0 flex-col items-center rounded-lg p-0.5 hover:bg-pitch-stripe"
                  >
                    {open}
                  </button>
                ) : (
                  <span key={`open-${place}`} className="p-0.5">
                    {open}
                  </span>
                )
              }
              const player = squad.byId.get(id)
              const shown = player?.player.nickname ?? player?.player.firstName ?? nameOf(squad, id)
              const body = (
                <>
                  {player ? (
                    <PlayerAvatar
                      player={player.player}
                      size="sm"
                      zoomable={false}
                      className={cn(size.avatar, entering.has(id) && 'ring-2 ring-positive')}
                    />
                  ) : null}
                  <span className={cn('truncate text-xs leading-tight font-semibold', size.name)}>
                    {shown}
                  </span>
                </>
              )
              return onLeave ? (
                <button
                  key={id}
                  type="button"
                  data-testid={`next-pitch-player-${id}`}
                  aria-label={intl.formatMessage(
                    { id: 'nextMatch.row.out' },
                    { name: nameOf(squad, id) },
                  )}
                  onClick={() => {
                    onLeave(id)
                  }}
                  className="flex min-w-0 flex-col items-center rounded-lg p-0.5 hover:bg-pitch-stripe"
                >
                  {body}
                </button>
              ) : (
                <span key={id} className="flex min-w-0 flex-col items-center p-0.5">
                  {body}
                </span>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}
