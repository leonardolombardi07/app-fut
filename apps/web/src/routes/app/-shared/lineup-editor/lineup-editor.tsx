import {
  positionsOf,
  spotsOf,
  squadOf,
  waitingOf,
  type BoardPick,
  type BoardTarget,
  type Bonds,
  type Lineup,
  type PlayerId,
  type SessionId,
  type Spot,
  type TeamId,
  type TeamSheet,
} from '@repo/domain'
import { ChevronDown, UserPlus, X } from 'lucide-react'
import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { type GroupForm } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { space } from '@/lib/punctuation'
import { DragGhost } from '../drag/drag-ghost'
import { useDrag, type Point } from '../drag/use-drag'
import { teamLenses, useLens, type Lens } from '../lens/lens'
import { LensMenu } from '../lens/lens-menu'
import { FacesToggle } from '../lens/lineup-faces'
import { Pitch, type PitchPlace } from '../pitch'
import { PlayerMarker } from '../player-marker'
import { PlayerLink, usePeek } from '../player-peek'
import { ColumnAdd } from '../player-add/column-add'
import { levelOf, useRelationTo } from '../team-board/board-state'
import { PlayerFacts } from '../team-board/player-facts'
import { RelationMark } from '../team-board/relation-mark'
import { moved, placed, reshaped, type Edit } from '../team-board/team-actions'
import { addingOffers, newPlayerIn, type BoardAdding } from '../team-board/adding'
import { useSettled } from '../use-settled'
import { type Squad } from '../use-squad'
import { CompareIcon } from '../compare-icon'
import { PitchHeading } from './pitch-heading'
import { QuickCompare } from './quick-compare'
import { TeamShape } from './team-shape'
import { WaitingDock, WaitingDockItem } from './waiting-dock'
import { setWaitingLayout, useWaitingLayout } from './waiting-layout'
import { useTeamName } from '@/lib/team-label'
import { Faces } from '../stats/faces'
import { type BoardKeepers } from '../team-board/team-board'
import { PositionAbbreviation, RoleAbbreviation } from '../position-abbreviation'

const dropButton =
  'min-h-11 w-full rounded-xl border-2 border-dashed border-text px-2 text-sm font-semibold'
const addClass =
  'flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-sm font-semibold text-text-muted hover:bg-surface-muted hover:text-text md:min-h-10'

/* More waiting than one row holds on a wide board: they go in a column beside the pitches. */
const besideFrom = 9

/* How far an arrow key moves a selected player, in hundredths of the half; with Shift, further. */
const nudge = 4
const bigNudge = 12

const arrows: Partial<Record<string, Spot>> = {
  ArrowUp: { x: 0, y: 1 },
  ArrowDown: { x: 0, y: -1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
}

/** Where a point lands on a team's upright half, in the team's frame; past an edge is the edge. */
function spotIn(area: HTMLElement, point: Point): Spot | undefined {
  const box = area.getBoundingClientRect()
  if (box.width === 0 || box.height === 0) return undefined
  const x = ((point.x - box.left) / box.width) * 100
  const y = ((box.bottom - point.y) / box.height) * 100
  return {
    x: Math.round(Math.min(100, Math.max(0, x))),
    y: Math.round(Math.min(100, Math.max(0, y))),
  }
}

type Drop = { key: string; spot?: { teamId: TeamId; spot: Spot } }

const keyOf = {
  player: (pick: BoardPick) => `player/${pick.teamId ?? 'waiting'}/${pick.playerId}`,
  slot: (teamId: TeamId, index: number) => `slot/${teamId}/${index}`,
  bench: (teamId: TeamId) => `bench/${teamId}`,
  team: (teamId: TeamId) => `team/${teamId}`,
  waiting: 'waiting',
}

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
 * People stand where they are put, and the formation follows the zones they
 * stand in. Drag; or tap a player and then where they go; or tap a free place
 * and then who takes it; or, with a player selected, the arrow keys: all end
 * in the same domain move.
 */
export function LineupEditor<Team extends TeamSheet>({
  teams,
  focusId,
  squad,
  bonds,
  form,
  shapes = false,
  teamShape,
  lens: shownLens,
  onEdit,
  matches,
  hiddenTeams,
  teamMenu,
  teamBadge,
  teamFormation,
  teamName,
  sessionId,
  quickCompare = false,
  selectionNote,
  onParticipants,
  adding,
  contentClass,
  dock = false,
  floating,
  goalKeepers,
}: {
  teams: Team[]
  /** Show only this team. The others still say who is not waiting. */
  focusId?: TeamId
  squad: Squad
  bonds: Bonds
  /** For the lenses. Without it a marker shows the score and there is no menu. */
  form?: Pick<GroupForm, 'records'> | undefined
  shapes?: boolean
  /** With `shapes`, in place of a team's size and formation under its pitch. */
  teamShape?: ((team: Team, change: (lineup: Lineup) => void) => ReactNode) | undefined
  /** Chosen outside, as in a toolbar. Without it the editor has its own menu. */
  lens?: Lens
  /** Absent for who may only look. */
  onEdit: ((edit: Edit<Team>) => void) | undefined
  /** Who stands out, from the board's filter: the others fade, as places cannot hide. */
  matches?: ((playerId: PlayerId) => boolean) | undefined
  hiddenTeams?: ReadonlySet<TeamId> | undefined
  teamMenu?: ((team: Team) => ReactNode) | undefined
  teamBadge?: ((team: Team) => ReactNode) | undefined
  teamFormation?: ((team: Team) => ReactNode) | undefined
  teamName?: ((team: Team) => ReactNode) | undefined
  /** The session these teams play: with it, a selected player can be compared with another. */
  sessionId?: SessionId | undefined
  /**
   * Comparing a selected player shows the light comparison in the selection
   * first, with the full one in the panel a tap away. Off: straight to the panel.
   */
  quickCompare?: boolean
  selectionNote?: ((pick: BoardPick) => ReactNode) | undefined
  /** Opens the list of who is going, from the people waiting. */
  onParticipants?: (() => void) | undefined
  adding?: BoardAdding | undefined
  /** On the waiting area and the pitches, such as the board's zoom. */
  contentClass?: string | undefined
  /** Who waits in a `WaitingDock`, for a board of several teams; one team in focus has them beside it. */
  dock?: boolean
  /** Floats over the editor's foot on a phone; out of the way while a selection's bar is there. */
  floating?: ReactNode
  /** The shared goalkeepers: while they keep both goals (`squad.goalKept`), an empty goal shows them. */
  goalKeepers?: BoardKeepers | undefined
}) {
  const intl = useIntl()
  const called = useTeamName()
  const format = useFormat()
  const [tapped, setTapped] = useState<BoardPick>()
  /* The other way round: a free place chosen first, waiting for who takes it. */
  const [tappedPlace, setTappedPlace] = useState<{ teamId: TeamId; index: number }>()
  /* The selected player waits for whom to be compared with. */
  const [comparing, setComparing] = useState(false)
  const [versus, setVersus] = useState<{ of: PlayerId; with: PlayerId }>()
  const peek = usePeek()
  const [ownLens, setLens] = useState<Lens>('rating')
  /* This person's view of who waits. Never saved. */
  const [waitingOpen, setWaitingOpen] = useState(true)
  const waitingListId = useId()
  const lens = shownLens ?? ownLens
  const read = useLens(lens, squad, form)
  const editable = onEdit !== undefined
  const keeperFaces = useMemo(
    () =>
      new Map(
        (goalKeepers?.list ?? []).flatMap((id) => {
          const person = squad.byId.get(id)
          return person ? [[id, person.player] as const] : []
        }),
      ),
    [goalKeepers?.list, squad.byId],
  )
  const focused = focusId !== undefined
  const shown = focused
    ? teams.filter((team) => team.id === focusId)
    : teams.filter((team) => hiddenTeams?.has(team.id) !== true)

  const waiting = useMemo(() => waitingOf(teams, squad.poolIds), [teams, squad.poolIds])
  const targets = useMemo(() => targetsOf(teams, waiting), [teams, waiting])
  /* A selection that no longer exists (someone's move, a re-balance) is no selection. */
  const picked = editable && tapped && targets.has(keyOf.player(tapped)) ? tapped : undefined
  const pickedPerson = picked && squad.byId.get(picked.playerId)
  const versusPerson =
    picked && versus?.of === picked.playerId ? squad.byId.get(versus.with) : undefined
  /* A place someone took meanwhile, or of a team that is gone, is no longer chosen. */
  const placeTeam = tappedPlace && teams.find((team) => team.id === tappedPlace.teamId)
  const awaited =
    editable &&
    !picked &&
    tappedPlace &&
    placeTeam &&
    placeTeam.lineup.slots[tappedPlace.index] === null
      ? {
          key: keyOf.slot(tappedPlace.teamId, tappedPlace.index),
          team: placeTeam,
          position: positionsOf(placeTeam.lineup)[tappedPlace.index],
        }
      : undefined

  function openFull(of: PlayerId, other: PlayerId): void {
    peek?.(of, {
      compareWith: other,
      ...(sessionId === undefined ? {} : { sessionId }),
    })
  }

  function unselect(): void {
    setTapped(undefined)
    setComparing(false)
    setVersus(undefined)
  }

  /** Whether the move was made: one the domain refuses changes nothing. */
  function apply(pick: BoardPick, key: string): boolean {
    const target = targets.get(key)
    if (!target || !onEdit) return false
    const edit = moved(teams, squad, pick, target)
    if (!edit) return false
    setTapped(undefined)
    setTappedPlace(undefined)
    onEdit(edit)
    return true
  }

  /**
   * Placed by tap or by arrows, the selection stays, so arrows can carry on.
   * Dropped there by a drag, nobody is left selected: a selection hides
   * "Adicionar jogador" and turns the next tap into a move, which nobody who
   * only dragged asked for. Someone who cannot stand there (the team is full,
   * so they would join its bench; or the line is crowded) is dropped on the
   * team instead.
   */
  function stand(pick: BoardPick, teamId: TeamId, spot: Spot, by: 'tap' | 'drag' = 'tap'): void {
    if (!onEdit) return
    const edit = placed(teams, squad, pick, teamId, spot)
    if (!edit) {
      apply(pick, keyOf.team(teamId))
      return
    }
    setTapped(by === 'drag' ? undefined : { playerId: pick.playerId, teamId })
    setTappedPlace(undefined)
    onEdit(edit)
  }

  const docked = dock && !focused
  const waitingRow = useWaitingLayout() === 'row'

  /* The box each team's spots are measured in. */
  const areas = useRef(new Map<TeamId, HTMLElement>())

  function locate(_pick: BoardPick, point: Point): Drop | undefined {
    const under = document.elementFromPoint(point.x, point.y)
    const key = under?.closest<HTMLElement>('[data-drop]')?.dataset.drop
    /* A player or a free place wins: the grass is what lies between them. */
    if (key !== undefined && !key.startsWith('team/')) return { key }
    for (const [teamId, area] of areas.current) {
      /* The grass around the box counts too: it stands at the edge. */
      if (!under || !area.parentElement?.contains(under)) continue
      const spot = spotIn(area, point)
      if (spot) return { key: keyOf.team(teamId), spot: { teamId, spot } }
    }
    return key === undefined ? undefined : { key }
  }

  const drag = useDrag<BoardPick, Drop>({
    locate,
    onDrop(pick, { key, spot }) {
      if (spot) stand(pick, spot.teamId, spot.spot, 'drag')
      else apply(pick, key)
    },
  })

  /* Arrow keys move the selected player a step; a run of steps is one edit. */
  const [nudged, setNudged] = useState<{ pick: BoardPick; spot: Spot }>()
  const settleNudge = useSettled(function settled(at: { pick: BoardPick; spot: Spot }): void {
    setNudged(undefined)
    if (at.pick.teamId !== null) stand(at.pick, at.pick.teamId, at.spot)
  })

  function onArrow(event: KeyboardEvent, pick: BoardPick, team: Team): void {
    const direction = arrows[event.key]
    const index = team.lineup.slots.indexOf(pick.playerId)
    if (!direction || index < 0) return
    event.preventDefault()
    const from =
      nudged?.pick.playerId === pick.playerId
        ? nudged.spot
        : (spotsOf(team.lineup)[index] ?? { x: 50, y: 50 })
    const step = event.shiftKey ? bigNudge : nudge
    const spot = {
      x: Math.min(100, Math.max(0, from.x + direction.x * step)),
      y: Math.min(100, Math.max(0, from.y + direction.y * step)),
    }
    setNudged({ pick, spot })
    settleNudge({ pick, spot })
  }
  const held = drag.active?.item
  const over = drag.active?.drop?.key
  const focus = held ?? picked
  const relationTo = useRelationTo(focus?.playerId, bonds, squad.poolIds)
  const heldPerson = held && squad.byId.get(held.playerId)
  /* The team whose zones show: where the player in hand or selected would stand. */
  const placing: TeamId | undefined =
    drag.active?.drop?.spot?.teamId ?? (held ?? picked)?.teamId ?? awaited?.team.id ?? undefined

  function tap(pick: BoardPick): void {
    /* Choosing whom to compare with, or whom else: the tap picks them, it moves nobody. */
    if (picked && (comparing || versusPerson !== undefined)) {
      setComparing(false)
      if (pick.playerId === picked.playerId) {
        if (versusPerson) unselect()
        return
      }
      if (quickCompare) setVersus({ of: picked.playerId, with: pick.playerId })
      else {
        openFull(picked.playerId, pick.playerId)
        setTapped(undefined)
      }
      return
    }
    setVersus(undefined)
    if (awaited) {
      apply(pick, awaited.key)
      return
    }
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
        onKeyDown={(event) => {
          if (selected && team) onArrow(event, pick, team)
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

  function place(team: Team, { index, role, position, playerId }: PitchPlace) {
    if (playerId !== null) return marker({ playerId, teamId: team.id }, team)
    const key = keyOf.slot(team.id, index)
    const chosen = awaited?.key === key
    const className = cn(
      'flex size-13 items-center justify-center rounded-full border-2 text-xs font-bold',
      chosen ? 'animate-pulse border-solid' : 'border-dashed',
      over === key || picked || chosen ? 'border-on-pitch' : 'border-pitch-line',
    )
    /* The goal a shared goalkeeper takes each match: who they are, in place of the role. */
    const sharedGoal =
      index === 0 && squad.goalKept === true && goalKeepers !== undefined
        ? goalKeepers
        : undefined
    if (sharedGoal) {
      const caption = (
        <>
          <span
            className={cn(
              'flex size-13 items-center justify-center rounded-full border-2',
              chosen ? 'animate-pulse border-solid' : 'border-dashed',
              over === key || picked || chosen ? 'border-on-pitch' : 'border-pitch-line',
            )}
          >
            <Faces ids={sharedGoal.list} players={keeperFaces} />
          </span>
          <span className="max-w-20 text-center text-xs leading-tight font-semibold">
            <FormattedMessage id={`keepers.title.${sharedGoal.of}`} />
          </span>
          <span className="sr-only">
            {space}
            <FormattedMessage id="board.place.free" values={{ team: called(team) }} />
          </span>
        </>
      )
      const goalClass = 'flex flex-col items-center gap-1 rounded-xl'
      return picked || editable ? (
        <button
          type="button"
          data-drop={key}
          aria-pressed={picked ? undefined : chosen}
          data-testid={`place-${team.id}-${index}`}
          className={goalClass}
          onClick={() => {
            if (picked) apply(picked, key)
            else setTappedPlace(chosen ? undefined : { teamId: team.id, index })
          }}
        >
          {caption}
        </button>
      ) : (
        <span data-testid={`shared-goal-${team.id}`} className={goalClass}>
          {caption}
        </span>
      )
    }
    const label = (
      <>
        {editable ? (
          <PositionAbbreviation position={position} look="plain" within="control" />
        ) : (
          <RoleAbbreviation role={role} look="plain" within="control" />
        )}
        <span className="sr-only">
          {space}
          <FormattedMessage id="board.place.free" values={{ team: called(team) }} />
        </span>
      </>
    )
    return picked ? (
      <button
        type="button"
        data-drop={key}
        data-testid={`place-${team.id}-${index}`}
        className={className}
        onClick={() => {
          apply(picked, key)
        }}
      >
        {label}
      </button>
    ) : editable ? (
      <button
        type="button"
        data-drop={key}
        aria-pressed={chosen}
        data-testid={`place-${team.id}-${index}`}
        className={className}
        onClick={() => {
          setTappedPlace(chosen ? undefined : { teamId: team.id, index })
        }}
      >
        {label}
      </button>
    ) : (
      <span className={className}>{label}</span>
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
          <ul className={cn('grid grid-cols-4 gap-1', focused && '@xl:grid-cols-3')}>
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
            data-testid={`move-to-bench-${team.id}`}
            className={dropButton}
            onClick={() => {
              apply(picked, key)
            }}
          >
            <FormattedMessage id="board.move.bench" values={{ team: called(team) }} />
          </button>
        ) : null}
      </div>
    )
  }

  const beside = !docked && !focused && waitingOpen && waiting.length >= besideFrom

  const participants =
    onParticipants === undefined ? null : (
      <Button
        variant="ghost"
        size="sm"
        data-testid="board-participants"
        className="-my-1 shrink-0"
        onClick={onParticipants}
      >
        <UserPlus aria-hidden="true" className="size-4" />
        <FormattedMessage id="board.participants" />
      </Button>
    )

  function addTo(column: TeamId | null, testId: string) {
    if (adding === undefined || picked || !addingOffers(adding, column)) return null
    return (
      <ColumnAdd
        groups={() => adding.groups(column)}
        onPick={(playerId) => {
          adding.pick(playerId, column)
        }}
        onCreate={newPlayerIn(adding, column)}
        buttonClass={addClass}
        testId={testId}
      />
    )
  }

  const waitingArea = docked ? (
    waiting.length > 0 || editable ? (
      <WaitingDock
        count={waiting.length}
        /* A free place waiting for someone opens it: they are who it is chosen from. */
        open={waitingOpen || awaited !== undefined}
        onToggle={() => {
          setWaitingOpen(!waitingOpen)
        }}
        listId={waitingListId}
        dropKey={editable ? keyOf.waiting : undefined}
        over={over === keyOf.waiting}
        onMoveHere={
          picked && picked.teamId !== null
            ? () => {
                apply(picked, keyOf.waiting)
              }
            : undefined
        }
        add={addTo(null, 'add-player-waiting')}
        onParticipants={onParticipants}
        row={waitingRow}
        onLayout={() => {
          setWaitingLayout(waitingRow ? 'column' : 'row')
        }}
      >
        {waiting.map((playerId) => (
          <WaitingDockItem key={playerId} row={waitingRow}>
            {marker({ playerId, teamId: null }, undefined)}
          </WaitingDockItem>
        ))}
      </WaitingDock>
    ) : null
  ) : waiting.length === 0 && editable && !picked ? (
    <div
      data-drop={keyOf.waiting}
      data-testid="board-waiting"
      className={cn(
        'flex min-h-10 items-center gap-2 rounded-xl border border-dashed border-border pr-1 pl-3 text-sm text-text-muted',
        over === keyOf.waiting && 'bg-drop',
      )}
    >
      <p className="min-w-0 flex-1">
        <FormattedMessage id="board.waiting.empty" />
      </p>
      {participants}
    </div>
  ) : waiting.length > 0 || editable ? (
    <section
      aria-label={intl.formatMessage({ id: 'board.waiting' })}
      data-drop={editable ? keyOf.waiting : undefined}
      data-testid="board-waiting"
      className={cn(
        'rounded-2xl bg-surface-muted p-2',
        !focused && '@container/waiting',
        beside && '@4xl:sticky @4xl:top-0 @4xl:order-last @4xl:w-64 @4xl:shrink-0',
        over === keyOf.waiting && 'bg-drop',
      )}
    >
      {focused ? (
        <div className="flex items-center gap-1">
          <h3 className="min-w-0 flex-1 px-1 text-sm font-semibold">
            <FormattedMessage id="board.waiting.count" values={{ count: waiting.length }} />
          </h3>
          {participants}
        </div>
      ) : (
        /* Folded, it is still where a player is dropped to take them off a team. */
        <div className="flex flex-wrap items-center gap-1">
          <h3 className="min-w-28 flex-1 text-sm font-semibold">
            <button
              type="button"
              aria-expanded={waitingOpen}
              aria-controls={waitingListId}
              data-testid="board-waiting-toggle"
              className="-m-1 flex min-h-11 w-full items-center gap-1 rounded-xl px-2 text-left hover:bg-surface md:min-h-9"
              onClick={() => {
                setWaitingOpen(!waitingOpen)
              }}
            >
              <FormattedMessage id="board.waiting.count" values={{ count: waiting.length }} />
              <ChevronDown
                aria-hidden="true"
                className={cn('ml-auto size-4 transition-transform', waitingOpen && 'rotate-180')}
              />
            </button>
          </h3>
          {participants}
        </div>
      )}
      {!focused && !waitingOpen ? null : waiting.length === 0 ? (
        <p className="px-1 text-sm text-text-muted">
          <FormattedMessage id="board.waiting.none" />
        </p>
      ) : (
        <ul
          id={waitingListId}
          className={cn(
            'mt-2 grid gap-1',
            focused
              ? 'grid-cols-4 @xl:grid-cols-3'
              : /* Never taller than a few rows: the pitches stay in sight. */
                'max-h-60 grid-cols-3 overflow-y-auto @xs/waiting:grid-cols-4 @xl/waiting:grid-cols-8 @5xl/waiting:grid-cols-12',
            beside && '@4xl:max-h-160',
          )}
        >
          {waiting.map((playerId) => (
            <li key={playerId} className="flex min-w-0 justify-center">
              {marker({ playerId, teamId: null }, undefined)}
            </li>
          ))}
        </ul>
      )}
      {(!focused && !waitingOpen) || adding === undefined ? null : (
        <div className="mt-1">{addTo(null, 'add-player-waiting')}</div>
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
    <div className="@container/lineup flex flex-col gap-3" data-testid="lineup-editor">
      {/* A host that drives the lens (the board's pitch) holds the view's controls itself. */}
      {shownLens === undefined ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {form ? (
            <LensMenu value={lens} onValueChange={setLens} options={teamLenses} attributes />
          ) : null}
          <FacesToggle />
        </div>
      ) : null}
      <div
        className={cn(
          'flex flex-col gap-3',
          beside && '@4xl:flex-row @4xl:items-start',
          docked && !waitingRow && '@4xl/lineup:flex-row @4xl/lineup:items-start',
          contentClass,
        )}
      >
        {focused ? null : waitingArea}

        <div className="@container min-w-0 flex-1">
          <div
            className={cn(
              'grid grid-cols-1 items-start gap-3',
              focused
                ? '@xl:grid-cols-3'
                : shown.length === 2
                  ? '@xl:grid-cols-2'
                  : /* With the people waiting in a row above, three fit across a desktop. */
                    docked && waitingRow
                    ? '@xl:grid-cols-2 @4xl:grid-cols-3'
                    : '@xl:grid-cols-2 @5xl:grid-cols-3',
            )}
          >
            {shown.map((team) => {
              const canReceive = picked && !squadOf(team.lineup).includes(picked.playerId)
              const { average } = levelOf(team.lineup, squad)
              return (
                <section
                  key={team.id}
                  aria-label={called(team)}
                  data-drop={editable ? keyOf.team(team.id) : undefined}
                  data-testid={`team-${team.id}`}
                  className={cn('min-w-0', focused && '@xl:col-span-2')}
                >
                  <div className="overflow-hidden rounded-2xl">
                    <PitchHeading
                      team={team}
                      menu={teamMenu?.(team)}
                      badge={teamBadge?.(team)}
                      formation={teamFormation?.(team)}
                      name={teamName?.(team)}
                    >
                      {average === null ? null : (
                        <span className="font-display text-xl leading-none">
                          <span className="sr-only">
                            <FormattedMessage id="board.average" />
                            {space}
                          </span>
                          <span data-testid={`average-${team.id}`}>{format.average(average)}</span>
                        </span>
                      )}
                    </PitchHeading>
                    <Pitch
                      lineup={team.lineup}
                      renderPlace={(spot) => place(team, spot)}
                      free={editable}
                      zones={placing === team.id}
                      areaRef={(element) => {
                        if (element) areas.current.set(team.id, element)
                        else areas.current.delete(team.id)
                      }}
                      moving={
                        nudged?.pick.teamId === team.id
                          ? {
                              index: team.lineup.slots.indexOf(nudged.pick.playerId),
                              spot: nudged.spot,
                            }
                          : undefined
                      }
                      onAreaClick={
                        picked
                          ? (point) => {
                              const area = areas.current.get(team.id)
                              const spot = area && spotIn(area, point)
                              if (spot) stand(picked, team.id, spot)
                            }
                          : undefined
                      }
                      {...(focused ? { className: 'min-h-144' } : {})}
                    />
                    {focused ? null : <div className="bg-surface-muted">{bench(team)}</div>}
                  </div>
                  <div className="mt-2 flex flex-col gap-2">
                    {picked && canReceive ? (
                      <button
                        type="button"
                        data-testid={`move-to-${team.id}`}
                        className={dropButton}
                        onClick={() => {
                          apply(picked, keyOf.team(team.id))
                        }}
                      >
                        <FormattedMessage id="board.move.team" values={{ team: called(team) }} />
                      </button>
                    ) : null}
                    {addTo(team.id, `add-player-${team.id}`)}
                    {shapes && onEdit ? (
                      <div data-testid={`shape-${team.id}`}>
                        {teamShape?.(team, (lineup) => {
                          onEdit(reshaped(teams, team, lineup))
                        }) ?? (
                          <TeamShape
                            lineup={team.lineup}
                            onChange={(lineup) => {
                              onEdit(reshaped(teams, team, lineup))
                            }}
                          />
                        )}
                      </div>
                    ) : null}
                  </div>
                </section>
              )
            })}
            {focused ? (
              <div className="flex min-w-0 flex-col gap-3">
                {shown.map((team) => (
                  <div key={team.id} className="rounded-2xl bg-surface-muted">
                    {bench(team)}
                  </div>
                ))}
                {waitingArea}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {picked && pickedPerson ? (
        <section
          aria-label={intl.formatMessage({ id: 'board.selected' }, { name: pickedPerson.name })}
          data-testid="board-selection"
          className="bottom-over-nav sticky z-10 rounded-2xl border-2 border-text bg-surface p-3"
        >
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1">
              <span className="block truncate font-semibold">
                {versusPerson ? <FormattedMessage id="quickCompare.title" /> : pickedPerson.name}
              </span>
              {versusPerson ? null : (
                <span role="status" className="block text-xs text-text-muted">
                  <FormattedMessage
                    id={comparing ? 'board.selected.compareHint' : 'board.selected.hint'}
                  />
                </span>
              )}
            </p>
            {sessionId !== undefined && peek !== undefined ? (
              versusPerson ? (
                <Button
                  variant="secondary"
                  size="sm"
                  data-testid="board-selection-compare-full"
                  onClick={() => {
                    openFull(pickedPerson.id, versusPerson.id)
                    unselect()
                  }}
                >
                  <CompareIcon className="size-4" />
                  <FormattedMessage id="quickCompare.full" />
                </Button>
              ) : (
                <Button
                  variant={comparing ? 'primary' : 'secondary'}
                  size="sm"
                  aria-pressed={comparing}
                  data-testid="board-selection-compare"
                  onClick={() => {
                    setComparing(!comparing)
                  }}
                >
                  <CompareIcon className="size-4" />
                  <FormattedMessage id="board.selected.compare" />
                </Button>
              )
            ) : null}
            <IconButton
              label={intl.formatMessage({
                id: versusPerson ? 'quickCompare.close' : 'board.selected.close',
              })}
              data-testid="board-selection-close"
              onClick={() => {
                if (versusPerson) setVersus(undefined)
                else unselect()
              }}
            >
              <X aria-hidden="true" />
            </IconButton>
          </div>
          {versusPerson ? (
            <div className="mt-1">
              <QuickCompare a={pickedPerson} b={versusPerson} />
            </div>
          ) : (
            <>
              <PlayerFacts person={pickedPerson} teams={teams} bonds={bonds} />
              {selectionNote?.(picked)}
            </>
          )}
        </section>
      ) : null}

      {awaited ? (
        <section
          aria-label={intl.formatMessage({ id: 'board.place.chosen' })}
          data-testid="board-place-chosen"
          className="bottom-over-nav sticky z-10 flex items-center gap-2 rounded-2xl border-2 border-text bg-surface p-3"
        >
          <p className="min-w-0 flex-1">
            <span className="block truncate font-semibold">
              <FormattedMessage
                id="board.place.chosen.where"
                values={{
                  position:
                    awaited.position === undefined
                      ? ''
                      : intl.formatMessage({ id: `position.${awaited.position}` }),
                  team: called(awaited.team),
                }}
              />
            </span>
            <span role="status" className="block text-xs text-text-muted">
              <FormattedMessage id="board.place.chosen.hint" />
            </span>
          </p>
          <IconButton
            label={intl.formatMessage({ id: 'board.place.chosen.close' })}
            data-testid="board-place-chosen-close"
            onClick={() => {
              setTappedPlace(undefined)
            }}
          >
            <X aria-hidden="true" />
          </IconButton>
        </section>
      ) : null}

      {floating === undefined || picked || awaited ? null : (
        /* Only the button takes taps: the row it floats in lets the pitch under it through. */
        <div className="bottom-over-nav pointer-events-none sticky z-10 flex justify-end md:hidden">
          <div className="pointer-events-auto">{floating}</div>
        </div>
      )}

      {held && heldPerson ? (
        <DragGhost ghostRef={drag.ghostRef}>
          <div className="w-24 rounded-xl bg-pitch py-2 text-on-pitch shadow-xl">
            <PlayerMarker
              person={heldPerson}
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
