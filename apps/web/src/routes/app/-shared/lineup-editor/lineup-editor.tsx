import {
  squadOf,
  waitingOf,
  type BoardPick,
  type BoardTarget,
  type Bonds,
  type PlayerId,
  type TeamId,
  type TeamSheet,
} from '@repo/domain'
import { X } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { type GroupInsights } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { space } from '@/lib/punctuation'
import { DragGhost } from '../drag/drag-ghost'
import { useDrag, type Point } from '../drag/use-drag'
import { teamLenses, useLens, type Lens } from '../lens/lens'
import { LensMenu } from '../lens/lens-menu'
import { Pitch, type PitchPlace } from '../pitch'
import { PlayerMarker } from '../player-marker'
import { PlayerLink } from '../player-peek'
import { levelOf, useRelationTo } from '../team-board/board-state'
import { PlayerFacts } from '../team-board/player-facts'
import { RelationMark } from '../team-board/relation-mark'
import { moved, reshaped, type Edit } from '../team-board/team-actions'
import { type Squad } from '../use-squad'
import { PitchHeading } from './pitch-heading'
import { TeamShape } from './team-shape'

const dropButton =
  'min-h-11 w-full rounded-xl border-2 border-dashed border-text px-2 text-sm font-semibold'

const keyOf = {
  player: (pick: BoardPick) => `player/${pick.teamId ?? 'waiting'}/${pick.playerId}`,
  slot: (teamId: TeamId, index: number) => `slot/${teamId}/${index}`,
  bench: (teamId: TeamId) => `bench/${teamId}`,
  team: (teamId: TeamId) => `team/${teamId}`,
  waiting: 'waiting',
}

/** Every place something can be dropped right now, by key. */
function targetsOf(
  teams: readonly TeamSheet[],
  waiting: readonly PlayerId[],
): ReadonlyMap<string, BoardTarget> {
  const targets = new Map<string, BoardTarget>([[keyOf.waiting, { kind: 'waiting' }]])
  for (const playerId of waiting) {
    const pick = { playerId, teamId: null }
    targets.set(keyOf.player(pick), { kind: 'player', pick })
  }
  for (const { id: teamId, lineup } of teams) {
    targets.set(keyOf.team(teamId), { kind: 'team', teamId })
    targets.set(keyOf.bench(teamId), { kind: 'bench', teamId })
    lineup.slots.forEach((_playerId, index) => {
      targets.set(keyOf.slot(teamId, index), { kind: 'slot', teamId, index })
    })
    for (const playerId of squadOf(lineup)) {
      const pick = { playerId, teamId }
      targets.set(keyOf.player(pick), { kind: 'player', pick })
    }
  }
  return targets
}

/**
 * Lineups on the grass, with their benches and who waits. Here a drop is about
 * places: onto a free one to take it, onto a player to trade. Drag, or tap a
 * player and then where they go: both end in the same domain move.
 */
export function LineupEditor<Team extends TeamSheet>({
  teams,
  focusId,
  squad,
  bonds,
  insights,
  shapes = false,
  lens: shownLens,
  onEdit,
  matches,
  hiddenTeams,
  teamMenu,
}: {
  teams: Team[]
  /** Show only this team. The others still say who is not waiting. */
  focusId?: TeamId
  squad: Squad
  bonds: Bonds
  /** For the lenses. Without it a marker shows the score and there is no menu. */
  insights?: GroupInsights | undefined
  /** Each team's size and formation are edited here too. */
  shapes?: boolean
  /** Chosen outside, as in a toolbar. Without it the editor has its own menu. */
  lens?: Lens
  /** Absent for who may only look. */
  onEdit: ((edit: Edit<Team>) => void) | undefined
  /** Who stands out, from the board's filter: the others fade, as places cannot hide. */
  matches?: ((playerId: PlayerId) => boolean) | undefined
  /** Teams out of sight, from the board's filter. */
  hiddenTeams?: ReadonlySet<TeamId> | undefined
  /** What a team can do, in the bar over its pitch. */
  teamMenu?: ((team: Team) => ReactNode) | undefined
}) {
  const intl = useIntl()
  const format = useFormat()
  const [tapped, setTapped] = useState<BoardPick>()
  const [ownLens, setLens] = useState<Lens>('rating')
  const lens = shownLens ?? ownLens
  const read = useLens(lens, squad, insights)
  const editable = onEdit !== undefined
  const focused = focusId !== undefined
  const shown = focused
    ? teams.filter((team) => team.id === focusId)
    : teams.filter((team) => hiddenTeams?.has(team.id) !== true)

  const waiting = useMemo(() => waitingOf(teams, squad.poolIds), [teams, squad.poolIds])
  const targets = useMemo(() => targetsOf(teams, waiting), [teams, waiting])
  /* A selection that no longer exists (an undo, a re-balance) is no selection. */
  const picked = editable && tapped && targets.has(keyOf.player(tapped)) ? tapped : undefined
  const pickedPerson = picked && squad.byId.get(picked.playerId)

  function apply(pick: BoardPick, key: string): void {
    const target = targets.get(key)
    if (!target || !onEdit) return
    const edit = moved(teams, squad, pick, target)
    if (!edit) return
    setTapped(undefined)
    onEdit(edit)
  }

  function locate(_pick: BoardPick, point: Point): { key: string } | undefined {
    const under = document.elementFromPoint(point.x, point.y)
    const key = under?.closest<HTMLElement>('[data-drop]')?.dataset.drop
    return key === undefined ? undefined : { key }
  }

  const drag = useDrag<BoardPick, { key: string }>({
    locate,
    onDrop(pick, { key }) {
      apply(pick, key)
    },
  })
  const held = drag.active?.item
  const over = drag.active?.drop?.key
  const focus = held ?? picked
  const relationTo = useRelationTo(focus?.playerId, bonds, squad.poolIds)
  const heldPerson = held && squad.byId.get(held.playerId)

  function tap(pick: BoardPick): void {
    if (picked?.playerId === pick.playerId && picked.teamId === pick.teamId) setTapped(undefined)
    else if (picked && !(picked.teamId === null && pick.teamId === null)) {
      apply(picked, keyOf.player(pick))
    } else setTapped(pick)
  }

  function marker(pick: BoardPick, team: Team | undefined) {
    const person = squad.byId.get(pick.playerId)
    if (!person) return null
    const key = keyOf.player(pick)
    const faded = matches !== undefined && !matches(person.id)
    const body = (
      <PlayerMarker
        person={person}
        kit={team?.kit}
        colours={team?.colours}
        lens={lens}
        value={read(person.id)}
        mark={<RelationMark relation={relationTo(person.id)} />}
      />
    )
    /* Looked at, not edited: a tap opens the player. Editing, a tap moves them. */
    if (!editable) {
      return (
        <PlayerLink
          playerId={person.id}
          className={cn(
            'flex w-full justify-center rounded-lg py-1.5 focus-visible:outline-2 focus-visible:outline-action',
            faded && 'opacity-30',
          )}
        >
          {body}
        </PlayerLink>
      )
    }
    const selected = picked?.playerId === pick.playerId && picked.teamId === pick.teamId
    const lifted = held?.playerId === pick.playerId && held.teamId === pick.teamId
    return (
      <button
        type="button"
        data-drop={key}
        aria-pressed={selected}
        data-testid={`board-player-${pick.teamId ?? 'waiting'}-${pick.playerId}`}
        onClick={() => {
          tap(pick)
        }}
        onPointerDown={(event) => {
          drag.press(event, pick)
        }}
        className={cn(
          'drag-source flex w-full max-w-24 min-w-0 cursor-grab justify-center rounded-xl border-2 py-1.5',
          selected ? 'border-current' : 'border-transparent',
          over === key && !lifted && 'border-dashed border-current',
          (lifted || faded) && 'opacity-30',
        )}
      >
        {body}
      </button>
    )
  }

  function place(team: Team, { index, role, playerId }: PitchPlace) {
    if (playerId !== null) return marker({ playerId, teamId: team.id }, team)
    const key = keyOf.slot(team.id, index)
    const className = cn(
      'flex size-13 items-center justify-center rounded-full border-2 border-dashed text-xs font-bold',
      over === key || picked ? 'border-on-pitch' : 'border-pitch-line',
    )
    const label = (
      <>
        <FormattedMessage id={`slot.${role}`} />
        <span className="sr-only">
          {space}
          <FormattedMessage id="board.place.free" values={{ team: team.name }} />
        </span>
      </>
    )
    return picked ? (
      <button
        type="button"
        data-drop={key}
        data-testid={`place-${team.kit}-${index}`}
        className={className}
        onClick={() => {
          apply(picked, key)
        }}
      >
        {label}
      </button>
    ) : (
      <span data-drop={editable ? key : undefined} className={className}>
        {label}
      </span>
    )
  }

  function bench(team: Team) {
    const key = keyOf.bench(team.id)
    const toBench = picked !== undefined && !team.lineup.bench.includes(picked.playerId)
    if (!editable && team.lineup.bench.length === 0) return null
    return (
      <div
        data-drop={editable ? key : undefined}
        className={cn('flex flex-col gap-1 p-2', over === key && 'bg-drop')}
      >
        <h4 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="board.bench" />
        </h4>
        {team.lineup.bench.length === 0 ? (
          <p className="py-2 text-xs text-text-muted">
            <FormattedMessage id="board.bench.none" />
          </p>
        ) : (
          <ul className="grid grid-cols-4 gap-1">
            {team.lineup.bench.map((playerId) => (
              <li key={playerId} className="flex min-w-0 justify-center">
                {marker({ playerId, teamId: team.id }, team)}
              </li>
            ))}
          </ul>
        )}
        {picked && toBench ? (
          <button
            type="button"
            data-testid={`move-to-bench-${team.kit}`}
            className={dropButton}
            onClick={() => {
              apply(picked, key)
            }}
          >
            <FormattedMessage id="board.move.bench" values={{ team: team.name }} />
          </button>
        ) : null}
      </div>
    )
  }

  /* Nobody waiting: one quiet line that still takes a drop. */
  const waitingArea =
    waiting.length === 0 && editable && !picked ? (
      <p
        data-drop={keyOf.waiting}
        data-testid="board-waiting"
        className={cn(
          'flex min-h-10 items-center rounded-xl border border-dashed border-border px-3 text-sm text-text-muted',
          over === keyOf.waiting && 'bg-drop',
        )}
      >
        <FormattedMessage id="board.waiting.empty" />
      </p>
    ) : waiting.length > 0 || editable ? (
      <section
        aria-label={intl.formatMessage({ id: 'board.waiting' })}
        data-drop={editable ? keyOf.waiting : undefined}
        data-testid="board-waiting"
        className={cn('rounded-2xl bg-surface-muted p-2', over === keyOf.waiting && 'bg-drop')}
      >
        <h3 className="px-1 text-sm font-semibold">
          <FormattedMessage id="board.waiting.count" values={{ count: waiting.length }} />
        </h3>
        {waiting.length === 0 ? (
          <p className="px-1 text-sm text-text-muted">
            <FormattedMessage id="board.waiting.none" />
          </p>
        ) : (
          <ul
            className={cn(
              'mt-2 grid grid-cols-4 gap-1',
              !focused && '@xl:grid-cols-8 @5xl:grid-cols-12',
            )}
          >
            {waiting.map((playerId) => (
              <li key={playerId} className="flex min-w-0 justify-center">
                {marker({ playerId, teamId: null }, undefined)}
              </li>
            ))}
          </ul>
        )}
        {picked && picked.teamId !== null ? (
          <button
            type="button"
            className={cn(dropButton, 'mt-2')}
            data-testid="move-to-waiting"
            onClick={() => {
              apply(picked, keyOf.waiting)
            }}
          >
            <FormattedMessage id="board.move.waiting" />
          </button>
        ) : null}
      </section>
    ) : null

  return (
    <div className="@container flex flex-col gap-3" data-testid="lineup-editor">
      {insights && shownLens === undefined ? (
        <LensMenu value={lens} onValueChange={setLens} options={teamLenses} attributes />
      ) : null}
      {focused ? null : waitingArea}

      <div
        className={cn(
          'grid grid-cols-1 items-start gap-3',
          focused
            ? 'lg:grid-cols-5'
            : shown.length === 2
              ? '@xl:grid-cols-2'
              : '@xl:grid-cols-2 @5xl:grid-cols-3',
        )}
      >
        {shown.map((team) => {
          const canReceive = picked && !squadOf(team.lineup).includes(picked.playerId)
          const { average } = levelOf(team.lineup, squad)
          return (
            <section
              key={team.id}
              aria-label={team.name}
              data-drop={editable ? keyOf.team(team.id) : undefined}
              data-testid={`team-${team.kit}`}
              className={cn('min-w-0', focused && 'lg:col-span-3')}
            >
              <div className="overflow-hidden rounded-2xl">
                <PitchHeading team={team} menu={teamMenu?.(team)}>
                  {average === null ? null : (
                    <span className="font-display text-xl leading-none">
                      <span className="sr-only">
                        <FormattedMessage id="board.average" />
                        {space}
                      </span>
                      <span data-testid={`average-${team.kit}`}>{format.average(average)}</span>
                    </span>
                  )}
                </PitchHeading>
                <Pitch
                  lineup={team.lineup}
                  renderPlace={(spot) => place(team, spot)}
                  {...(focused ? { className: 'min-h-128' } : {})}
                />
                {focused ? null : <div className="bg-surface-muted">{bench(team)}</div>}
              </div>
              <div className="mt-2 flex flex-col gap-2">
                {picked && canReceive ? (
                  <button
                    type="button"
                    data-testid={`move-to-${team.kit}`}
                    className={dropButton}
                    onClick={() => {
                      apply(picked, keyOf.team(team.id))
                    }}
                  >
                    <FormattedMessage id="board.move.team" values={{ team: team.name }} />
                  </button>
                ) : null}
                {shapes && onEdit ? (
                  <div data-testid={`shape-${team.kit}`}>
                    <TeamShape
                      lineup={team.lineup}
                      onChange={(lineup) => {
                        onEdit(reshaped(teams, team, lineup))
                      }}
                    />
                  </div>
                ) : null}
              </div>
            </section>
          )
        })}
        {focused ? (
          <div className="flex min-w-0 flex-col gap-3 lg:col-span-2">
            {shown.map((team) => (
              <div key={team.id} className="rounded-2xl bg-surface-muted">
                {bench(team)}
              </div>
            ))}
            {waitingArea}
          </div>
        ) : null}
      </div>

      {picked && pickedPerson ? (
        <section
          aria-label={intl.formatMessage({ id: 'board.selected' }, { name: pickedPerson.name })}
          data-testid="board-selection"
          className="sticky bottom-20 z-10 rounded-2xl border-2 border-text bg-surface p-3 md:bottom-4"
        >
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{pickedPerson.name}</span>
              <span role="status" className="block text-xs text-text-muted">
                <FormattedMessage id="board.selected.hint" />
              </span>
            </p>
            <IconButton
              label={intl.formatMessage({ id: 'board.selected.close' })}
              onClick={() => {
                setTapped(undefined)
              }}
            >
              <X aria-hidden="true" />
            </IconButton>
          </div>
          <PlayerFacts person={pickedPerson} teams={teams} bonds={bonds} />
        </section>
      ) : null}

      {held && heldPerson ? (
        <DragGhost ghostRef={drag.ghostRef}>
          <div className="w-24 rounded-xl bg-pitch py-2 text-on-pitch shadow-xl">
            <PlayerMarker
              person={heldPerson}
              kit={teams.find((team) => team.id === held.teamId)?.kit}
              colours={teams.find((team) => team.id === held.teamId)?.colours}
              lens={lens}
              value={read(held.playerId)}
            />
          </div>
        </DragGhost>
      ) : null}
    </div>
  )
}
