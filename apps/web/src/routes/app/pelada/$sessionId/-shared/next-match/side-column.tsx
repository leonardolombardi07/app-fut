import {
  isReinforcement,
  positionsOf,
  squadOf,
  type PlayerId,
  type Side,
  type TeamSheet,
} from '@repo/domain'
import { ChevronDown, LogOut, Plus } from 'lucide-react'
import { IconButton } from '@/components/ui/icon-button'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { useTeamName } from '@/lib/team-label'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { PositionAbbreviation } from '../../../../-shared/position-abbreviation'
import { levelOf } from '../../../../-shared/team-board/board-state'
import { nameOf, type Squad } from '../../../../-shared/use-squad'
import { type FillTarget } from './fill-place'
import { placeKeys, type PlaceMoves } from './place-moves'
import { SidePitch } from './side-pitch'
import { TeamMark } from '@/lib/team-mark'

export function WinnerColumn({ side, of }: { side: Side; of: readonly [TeamSheet, TeamSheet] }) {
  const teamName = useTeamName()
  return (
    <div
      className="flex min-w-0 flex-col gap-2 rounded-2xl border-2 border-dashed border-border p-3"
      data-testid={`next-side-${side}`}
    >
      <p className="font-display text-xl leading-none uppercase">
        <FormattedMessage id="nextMatch.winner" />
      </p>
      <p className="flex flex-wrap items-center gap-1.5 text-sm text-text-muted">
        {of.map((team) => (
          <TeamMark key={team.id} team={team} name={teamName(team)} size="sm" />
        ))}
        <FormattedMessage
          id="nextMatch.winner.of"
          values={{ home: teamName(of[0]), away: teamName(of[1]) }}
        />
      </p>
    </div>
  )
}

type SideProps = {
  side: Side
  team: TeamSheet
  /** How many of its empty places wait for whoever loses the match being played. */
  open: number
  squad: Squad
  /** Who did not play the last match. */
  entering: ReadonlySet<PlayerId>
  /** The team itself can be changed: it is the one coming in. */
  canChange: boolean
  /** Nobody of the goal in goal, and someone who could be. */
  noKeeper: boolean
  /** The team each person is of, when it is not this one: its badge is their mark. */
  lenderOf: (playerId: PlayerId) => TeamSheet | undefined
  /** What a narrow panel shows. A wide one shows both. */
  view: 'list' | 'pitch'
  /** A tap on a player: out of this match. Absent: read-only. */
  onLeave: ((playerId: PlayerId) => void) | undefined
  onAsk: ((target: FillTarget) => void) | undefined
  /** Choose who goes in goal. Absent: only said. */
  onKeeper: (() => void) | undefined
  /** The list is of places, whose people move by drag, tap or keyboard. Absent: a list of people. */
  moves?: PlaceMoves | undefined
}

export function SideColumn({
  side,
  team,
  open,
  squad,
  entering,
  canChange,
  noKeeper,
  lenderOf,
  view,
  onLeave,
  onAsk,
  onKeeper,
  moves,
}: SideProps) {
  const intl = useIntl()
  const teamName = useTeamName()
  const format = useFormat()
  const members = squadOf(team.lineup)
  const level = levelOf(team.lineup, squad)
  const size = team.lineup.slots.length
  const have = team.lineup.slots.filter((id) => id !== null).length
  const empty = size - have
  const name = teamName(team)
  const changeable = canChange && onAsk !== undefined
  const header = (
    <>
      <TeamMark team={team} name={name} size="sm" zoomable={!changeable} />
      <span className="min-w-0 flex-1 truncate font-display text-xl leading-none uppercase">
        {name}
      </span>
      {empty > 0 && members.length > 0 ? (
        <span className="shrink-0 text-xs text-text-muted tabular-nums">
          <FormattedMessage id="nextMatch.count" values={{ have, size }} />
        </span>
      ) : level.average === null ? null : (
        <span className="font-display text-xl leading-none">
          <span className="sr-only">
            <FormattedMessage id="nextMatch.side.level" values={{ level: '' }} />
          </span>
          {format.average(level.average)}
        </span>
      )}
    </>
  )
  function bodyOf(id: PlayerId): ReactNode {
    const player = squad.byId.get(id)
    const lender = isReinforcement(team, id) ? lenderOf(id) : undefined
    return (
      <>
        {player ? <PlayerAvatar player={player.player} size="sm" zoomable={false} /> : null}
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{nameOf(squad, id)}</span>
        {player?.position === undefined ? null : (
          <PositionAbbreviation
            position={player.position}
            size="sm"
            within={onLeave ? 'control' : undefined}
          />
        )}
        {lender ? (
          <span className="shrink-0" data-testid={`next-lent-${id}`}>
            <TeamMark
              team={lender}
              name={teamName(lender)}
              size="sm"
              zoomable={onLeave === undefined}
            />
            <span className="sr-only">
              <FormattedMessage id="nextMatch.fromTeam" values={{ team: teamName(lender) }} />
            </span>
          </span>
        ) : null}
        {entering.has(id) ? (
          <span className="shrink-0 text-xs text-positive">
            <FormattedMessage id="next.enters" />
          </span>
        ) : team.lineup.bench.includes(id) ? (
          <span className="shrink-0 text-xs text-text-muted">
            <FormattedMessage id="next.bench" />
          </span>
        ) : null}
      </>
    )
  }
  return (
    <div
      className="flex min-w-0 flex-col rounded-2xl border-2 border-border p-1.5"
      data-testid={`next-side-${side}`}
    >
      {changeable ? (
        <button
          type="button"
          data-testid={`next-side-${side}-change`}
          onClick={() => {
            onAsk({ kind: 'team', side })
          }}
          className="flex min-h-11 items-center gap-1.5 rounded-xl px-1 text-left hover:bg-surface-muted md:min-h-9"
        >
          {header}
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
          <span className="sr-only">
            <FormattedMessage id="nextMatch.side.change" />
          </span>
        </button>
      ) : (
        <p className="flex min-h-11 items-center gap-1.5 px-1 md:min-h-9">{header}</p>
      )}
      {noKeeper ? (
        onKeeper ? (
          <button
            type="button"
            data-testid={`next-keeper-${side}`}
            aria-label={intl.formatMessage({ id: 'nextMatch.keeper.label' }, { team: name })}
            onClick={() => {
              onKeeper()
            }}
            className="mx-1 mb-1 flex min-h-9 items-center justify-between gap-1 rounded-lg border border-border px-2 text-left text-xs font-semibold hover:bg-surface-muted"
          >
            <FormattedMessage id="nextMatch.keeper.none" />
            <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-text-muted" />
          </button>
        ) : (
          <p className="mx-1 mb-1 text-xs font-semibold text-text-muted">
            <FormattedMessage id="nextMatch.keeper.none" />
          </p>
        )
      ) : null}
      {members.length === 0 ? (
        <p className="px-1 pb-1 text-sm text-text-muted">
          <FormattedMessage id="next.noLineup" />
        </p>
      ) : (
        <>
          <ul className={cn('flex flex-col', view === 'pitch' && '@max-2xl:hidden')}>
            {moves ? (
              <ArrangedPlaces
                side={side}
                team={team}
                name={name}
                moves={moves}
                bodyOf={bodyOf}
                onLeave={onLeave}
                onAsk={onAsk}
              />
            ) : null}
            {moves
              ? null
              : members.map((id) => {
                  const body = bodyOf(id)
                  return (
                    <li key={id}>
                      {onLeave ? (
                        <button
                          type="button"
                          data-testid={`next-player-${id}`}
                          onClick={() => {
                            onLeave(id)
                          }}
                          className="flex min-h-11 w-full items-center gap-1.5 rounded-xl px-1 text-left hover:bg-surface-muted md:min-h-9"
                        >
                          {body}
                          <span className="sr-only">
                            <FormattedMessage id="nextMatch.act.out" />
                          </span>
                        </button>
                      ) : (
                        <div className="flex min-h-11 items-center gap-1.5 px-1 md:min-h-9">
                          {body}
                        </div>
                      )}
                    </li>
                  )
                })}
            {(moves ? [] : Array.from({ length: empty })).map((_, index) => (
              <li key={`place-${index}`}>
                {onAsk ? (
                  <button
                    type="button"
                    data-testid={`next-place-${side}`}
                    aria-label={intl.formatMessage({ id: 'nextMatch.place.fill' }, { team: name })}
                    onClick={() => {
                      onAsk({ kind: 'place', side })
                    }}
                    className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-dashed border-border px-2 text-left text-sm text-text-muted hover:bg-surface-muted md:min-h-9"
                  >
                    <Plus aria-hidden="true" className="size-4" />
                    <FormattedMessage id={index < open ? 'nextMatch.loser' : 'nextMatch.place'} />
                  </button>
                ) : (
                  <div className="flex min-h-11 items-center gap-2 rounded-xl border border-dashed border-border px-2 text-sm text-text-muted md:min-h-9">
                    <FormattedMessage id={index < open ? 'nextMatch.loser' : 'nextMatch.place'} />
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className={cn('@2xl:mt-1.5', view === 'list' && '@max-2xl:hidden')}>
            <SidePitch
              side={side}
              team={team}
              squad={squad}
              entering={entering}
              onLeave={onLeave}
              onFill={
                onAsk
                  ? () => {
                      onAsk({ kind: 'place', side })
                    }
                  : undefined
              }
            />
          </div>
        </>
      )}
    </div>
  )
}

/**
 * A side's places in pitch order, then its bench. A row is dragged onto
 * another place, a teammate or the bench; or tapped, then where it goes is
 * tapped; Enter and Space are taps. A free place takes whoever is selected,
 * else asks who fills it. The selected player can also leave the match.
 */
function ArrangedPlaces({
  side,
  team,
  name,
  moves,
  bodyOf,
  onLeave,
  onAsk,
}: {
  side: Side
  team: TeamSheet
  name: string
  moves: PlaceMoves
  bodyOf: (id: PlayerId) => ReactNode
  onLeave: ((playerId: PlayerId) => void) | undefined
  onAsk: ((target: FillTarget) => void) | undefined
}) {
  const intl = useIntl()
  const positions = positionsOf(team.lineup)
  const { picked, held, over } = moves
  const row =
    'flex min-h-11 w-full min-w-0 items-center gap-1.5 rounded-xl border-2 px-1 text-left md:min-h-9'

  function person(playerId: PlayerId) {
    const pick = { playerId, teamId: team.id }
    const key = placeKeys.player(pick)
    const selected = picked?.playerId === playerId && picked.teamId === team.id
    const lifted = held?.playerId === playerId && held.teamId === team.id
    return (
      <div className="flex min-w-0 flex-1 items-center gap-0.5">
        <button
          type="button"
          data-place-drop={key}
          data-testid={`next-player-${playerId}`}
          aria-pressed={selected}
          onClick={() => {
            moves.tap(pick)
          }}
          onPointerDown={(event) => {
            moves.press(event, pick)
          }}
          className={cn(
            row,
            'drag-source cursor-grab hover:bg-surface-muted',
            selected ? 'border-current' : 'border-transparent',
            over === key && !lifted && 'border-dashed border-current',
            lifted && 'opacity-30',
          )}
        >
          {bodyOf(playerId)}
        </button>
        {selected && onLeave ? (
          <IconButton
            label={intl.formatMessage({ id: 'nextMatch.act.outSelected' })}
            data-testid={`next-player-${playerId}-out`}
            className="text-danger"
            onClick={() => {
              moves.unselect()
              onLeave(playerId)
            }}
          >
            <LogOut aria-hidden="true" className="size-4" />
          </IconButton>
        ) : null}
      </div>
    )
  }

  return (
    <>
      {team.lineup.slots.map((playerId, index) => {
        const key = placeKeys.slot(team.id, index)
        const position = positions[index]
        return (
          <li key={key} data-place-drop={key} className="flex min-w-0 items-center gap-1">
            <span className="w-9 shrink-0 text-center">
              {position === undefined ? null : (
                <PositionAbbreviation position={position} look="plain" size="sm" />
              )}
            </span>
            {playerId === null ? (
              <button
                type="button"
                data-testid={`next-place-${side}`}
                aria-label={intl.formatMessage({ id: 'nextMatch.place.fill' }, { team: name })}
                disabled={!picked && !onAsk}
                onClick={() => {
                  if (!moves.send(key)) onAsk?.({ kind: 'place', side })
                }}
                className={cn(
                  row,
                  'border-dashed text-sm text-text-muted hover:bg-surface-muted',
                  over === key || picked ? 'border-current' : 'border-border',
                )}
              >
                <Plus aria-hidden="true" className="size-4" />
                <FormattedMessage id="nextMatch.place" />
              </button>
            ) : (
              person(playerId)
            )}
          </li>
        )
      })}
      <li
        data-place-drop={placeKeys.bench(team.id)}
        className={cn(
          'mt-1 flex flex-col gap-0.5 rounded-xl',
          over === placeKeys.bench(team.id) && 'bg-drop',
        )}
      >
        {team.lineup.bench.length > 0 || picked ? (
          <button
            type="button"
            data-testid={`next-bench-${side}`}
            disabled={!picked}
            onClick={() => {
              moves.send(placeKeys.bench(team.id))
            }}
            className="flex min-h-9 items-center px-1 text-left text-xs font-semibold tracking-wide text-text-muted uppercase enabled:hover:bg-surface-muted"
          >
            <FormattedMessage id="board.bench" />
          </button>
        ) : null}
        {team.lineup.bench.map((playerId) => (
          <div key={playerId} className="flex min-w-0 items-center gap-1 pl-10">
            {person(playerId)}
          </div>
        ))}
      </li>
    </>
  )
}
