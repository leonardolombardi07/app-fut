import {
  cardsOf,
  moveTeam,
  rolesOf,
  squadOf,
  waitingOf,
  type BoardPick,
  type BoardTeam,
  type Bonds,
  type GroupId,
  type PlayerId,
  type TeamId,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Plus, UserPlus } from 'lucide-react'
import { Fragment, useMemo, useRef, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { DragGhost } from '../drag/drag-ghost'
import { useDrag, type Point } from '../drag/use-drag'
import { usePan } from '../drag/use-pan'
import { ColumnAdd } from '../player-add/column-add'
import { nameOf, type Squad } from '../use-squad'
import { addingOffers, newPlayerIn, type BoardAdding } from './adding'
import { sessionOf, type BoardPlace } from './board-place'
import { columnMatcher, noColumnFilter, type ColumnFilter } from './board-filter'
import { relationOf, useRelationTo, useSharedPlayers } from './board-state'
import { type BoardStatus } from './board-status'
import { useBoardZoom, zoomClass } from './board-zoom'
import { cardSize, useCardDisplay } from './card-display'
import { ColumnFilterCue } from './column-filter'
import { usePeek } from '../player-peek'
import { PlayerMenu, PlayerPanelActions, type PlayerCommands } from './player-actions'
import { CardGhost, CardShadow, PlayerCard, type CardFacts } from './player-card'
import { PlayerFacts } from './player-facts'
import {
  cardSortLabels,
  inserted,
  moved,
  shared as sharedInto,
  sortedIds,
  type Edit,
} from './team-actions'
import { TeamHeader, type BenchCount } from './team-header'
import { WaitingMenu, type WaitingOrder } from './waiting-menu'
import { useTeamName } from '@/lib/team-label'

type Item = { kind: 'card'; pick: BoardPick } | { kind: 'team'; teamId: TeamId }
/** `index` counts the others in sight: what is dragged is not among them. */
type Drop = { kind: 'card'; teamId: TeamId | null; index: number } | { kind: 'team'; index: number }

const waitingColumn = 'waiting'
/** A column of the board: a team's, or the people waiting. */
type ColumnKey = TeamId | typeof waitingColumn
/* A column's width follows what its cards show (`cardSize`). */
const columnClass =
  'relative flex shrink-0 snap-start flex-col rounded-2xl border border-border bg-surface-muted'
const footerClass =
  'flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-semibold text-text-muted hover:bg-surface hover:text-text md:min-h-10'

/**
 * A place among the others in sight as a place among all of them: before the
 * same one, or last when it is after every one in sight.
 */
function realIndex<Id>(all: readonly Id[], shown: readonly Id[], index: number): number {
  const before = shown[index]
  return before === undefined ? all.length : all.indexOf(before)
}

/** How many of `boxes` are before a point, by their middles. */
function placesBefore(boxes: DOMRect[], point: number, axis: 'x' | 'y'): number {
  return boxes.filter((box) =>
    axis === 'x' ? box.left + box.width / 2 < point : box.top + box.height / 2 < point,
  ).length
}

/**
 * The teams as a Trello board: a column each and the people waiting first.
 * A card lands between the two it is dropped between; a column moves by its
 * head. It owns no teams: every change goes out as an edit.
 */
export function TeamBoard({
  groupId,
  place,
  teams,
  squad,
  bonds,
  onEdit,
  onAddTeam,
  onAbsent,
  onEditTies,
  onDuplicate,
  matches,
  hiddenTeams,
  onParticipants,
  waitingOrder: heldOrder,
  onWaitingOrder,
  waitingOrderLabel,
  adding: givenAdding,
  fill,
  status,
}: {
  /** What goes on around the teams, as read-only marks. Absent: only the teams. */
  status?: BoardStatus | undefined
  groupId: GroupId
  /** Whose teams these are: where a team's page lives, and whether there is a day's attendance. */
  place?: BoardPlace | undefined
  /** In board order. */
  teams: BoardTeam[]
  squad: Squad
  bonds: Bonds
  /** Absent for who may only look. */
  onEdit: ((edit: Edit) => void) | undefined
  onAddTeam: (() => void) | undefined
  onAbsent: ((playerId: PlayerId) => void) | undefined
  onEditTies: ((playerId: PlayerId) => void) | undefined
  /** A copy of a team's shape. Absent where copies make no sense. */
  onDuplicate?: ((team: BoardTeam) => void) | undefined
  /** Who shows, from the board's filter. Absent shows everyone. */
  matches?: ((playerId: PlayerId) => boolean) | undefined
  /** Columns out of sight, from the board's filter. */
  hiddenTeams?: ReadonlySet<TeamId> | undefined
  /** Shows the list of who is going (who is signed up, for a championship). */
  onParticipants?: (() => void) | undefined
  /**
   * How the people waiting are ordered, when the caller holds it because its
   * header sorts them too. Otherwise the board keeps it.
   */
  waitingOrder?: WaitingOrder | undefined
  onWaitingOrder?: ((order: WaitingOrder) => void) | undefined
  /** What the people waiting's own order is called here: confirming, or signing up. */
  waitingOrderLabel?: MessageKey | undefined
  /** Who a column's foot can add. Without it, a team's column offers the people waiting. */
  adding?: BoardAdding | undefined
  /** Takes the height that is left. Otherwise it is as tall as its tallest column. */
  fill: boolean
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const board = useRef<HTMLDivElement>(null)
  const pan = usePan()
  const [openPick, setOpenPick] = useState<BoardPick>()
  const peek = usePeek()
  /* Kept in sight while the others scroll. This person's view, so never saved. */
  const [pinnedId, setPinnedId] = useState<TeamId>()
  const editable = onEdit !== undefined
  const sessionId = sessionOf(place)
  const size = cardSize(useCardDisplay())
  const zoom = useBoardZoom()

  const waiting = useMemo(() => waitingOf(teams, squad.poolIds), [teams, squad.poolIds])
  const shownTeams = useMemo(
    () => (hiddenTeams ? teams.filter((team) => !hiddenTeams.has(team.id)) : teams),
    [teams, hiddenTeams],
  )
  /* Whether a team's average card counts the bench: one view for every column. */
  const [countsBench, setCountsBench] = useState(true)
  const bench: BenchCount | undefined = teams.some((team) => team.lineup.bench.length > 0)
    ? { counts: countsBench, onChange: setCountsBench }
    : undefined
  const [ownOrder, setOwnOrder] = useState<WaitingOrder>('confirmed')
  const waitingOrder = heldOrder ?? ownOrder
  const setWaitingOrder = onWaitingOrder ?? setOwnOrder
  /* Each column's own filter, on top of the board's. Also only a view. */
  const [columnFilters, setColumnFilters] = useState<ReadonlyMap<ColumnKey, ColumnFilter>>(
    () => new Map(),
  )
  const columnMatchers = useMemo(
    () =>
      new Map(
        [...columnFilters].flatMap(([key, filter]) => {
          const own = columnMatcher(filter, squad)
          return own ? [[key, own] as const] : []
        }),
      ),
    [columnFilters, squad],
  )
  function filterOf(column: ColumnKey): ColumnFilter {
    return columnFilters.get(column) ?? noColumnFilter
  }
  function setFilterOf(column: ColumnKey, filter: ColumnFilter): void {
    const next = new Map(columnFilters)
    next.set(column, filter)
    setColumnFilters(next)
  }
  /** Who a column shows: the board's filter and the column's own both have to let them through. */
  function inSight(column: ColumnKey, ids: readonly PlayerId[]): readonly PlayerId[] {
    const own = columnMatchers.get(column)
    if (!matches && !own) return ids
    return ids.filter((id) => (!matches || matches(id)) && (!own || own(id)))
  }
  /* The people waiting's own order: the one the board's owner gives, else the pool's. */
  const lineOrder = status?.waiting?.order
  const ownSequence = useMemo(() => {
    if (lineOrder === undefined) return squad.poolIds
    const inLine = new Set(lineOrder)
    return [...lineOrder, ...squad.poolIds.filter((id) => !inLine.has(id))]
  }, [lineOrder, squad.poolIds])
  /**
   * The people waiting in the order this person looks at them. By
   * confirmation, they are in the pool's order, which `waitingOf` keeps.
   */
  function ordered(ids: readonly PlayerId[]): readonly PlayerId[] {
    if (waitingOrder === 'confirmed') {
      const these = new Set(ids)
      return ownSequence.filter((id) => these.has(id))
    }
    return sortedIds(intl, squad, waitingOrder, ids)
  }
  const waitingShown = useMemo(() => {
    if (waitingOrder !== 'confirmed') return sortedIds(intl, squad, waitingOrder, waiting)
    if (lineOrder === undefined) return waiting
    const these = new Set(waiting)
    return ownSequence.filter((id) => these.has(id))
  }, [waitingOrder, waiting, intl, squad, lineOrder, ownSequence])
  const sharedIds = useSharedPlayers(teams)

  function locate(item: Item, point: Point): Drop | undefined {
    const root = board.current
    if (!root) return undefined
    const area = root.getBoundingClientRect()
    /* Let go outside the board, and it was never mind. */
    if (point.x < area.left || point.x > area.right) return undefined
    if (point.y < area.top - 24 || point.y > area.bottom + 24) return undefined

    const columns = [...root.querySelectorAll<HTMLElement>('[data-column]')]
    if (item.kind === 'team') {
      const others = columns.filter(
        ({ dataset }) => dataset.column !== waitingColumn && dataset.column !== item.teamId,
      )
      return {
        kind: 'team',
        index: placesBefore(
          others.map((column) => column.getBoundingClientRect()),
          point.x,
          'x',
        ),
      }
    }

    /* The whole height of a column takes the card. A pinned one covers those under it. */
    const under = document.elementFromPoint(point.x, point.y)?.closest<HTMLElement>('[data-column]')
    const column =
      under ??
      columns.find((element) => {
        const box = element.getBoundingClientRect()
        return point.x >= box.left && point.x <= box.right
      })
    if (!column) return undefined
    const { pick } = item
    if (column.dataset.column === waitingColumn) {
      /* Waiting has no order of its own: it shows where they will really be, in the order shown. */
      const all = ordered([...waiting.filter((id) => id !== pick.playerId), pick.playerId])
      const at = all.indexOf(pick.playerId)
      const before = new Set(at < 0 ? all : all.slice(0, at))
      const others = inSight(waitingColumn, all).filter((id) => id !== pick.playerId)
      return { kind: 'card', teamId: null, index: others.filter((id) => before.has(id)).length }
    }
    const team = teams.find((row) => row.id === column.dataset.column)
    if (!team) return undefined
    if (team.id !== pick.teamId && squadOf(team.lineup).includes(pick.playerId)) return undefined
    /* Only cards in sight are in the column: `land` turns the place into a real one. */
    const cards = [...column.querySelectorAll<HTMLElement>('[data-card]')].filter(
      (card) => card.dataset.card !== pick.playerId,
    )
    return {
      kind: 'card',
      teamId: team.id,
      index: placesBefore(
        cards.map((card) => card.getBoundingClientRect()),
        point.y,
        'y',
      ),
    }
  }

  function land(item: Item, drop: Drop): void {
    if (!onEdit) return
    if (item.kind === 'team') {
      if (drop.kind !== 'team') return
      const all = teams.filter((team) => team.id !== item.teamId).map((team) => team.id)
      const shown = all.filter((id) => !hiddenTeams?.has(id))
      const next = moveTeam(teams, item.teamId, realIndex(all, shown, drop.index))
      if (next !== teams) onEdit({ teams: next })
      return
    }
    if (drop.kind !== 'card') return
    const edit =
      drop.teamId === null
        ? moved(teams, squad, item.pick, { kind: 'waiting' })
        : inserted(
            teams,
            squad,
            item.pick,
            drop.teamId,
            cardIndex(item.pick, drop.teamId, drop.index),
          )
    if (edit) onEdit(edit)
  }

  function cardIndex(pick: BoardPick, teamId: TeamId, index: number): number {
    const team = teams.find((row) => row.id === teamId)
    if (!team) return index
    const all = cardsOf(team).filter((id) => id !== pick.playerId)
    return realIndex(all, inSight(teamId, all), index)
  }

  const drag = useDrag<Item, Drop>({ locate, onDrop: land })
  const held = drag.active
  const heldPick = held?.item.kind === 'card' ? held.item.pick : undefined
  const heldTeamId = held?.item.kind === 'team' ? held.item.teamId : undefined
  const cardDrop = held?.drop?.kind === 'card' ? held.drop : undefined
  const teamDrop = held?.drop?.kind === 'team' ? held.drop : undefined

  /* A player no longer there (someone else's move) closes their panel. */
  const opened =
    openPick &&
    (openPick.teamId === null
      ? waiting.includes(openPick.playerId)
      : teams.some(
          (team) => team.id === openPick.teamId && squadOf(team.lineup).includes(openPick.playerId),
        ))
      ? openPick
      : undefined
  const openedPerson = opened && squad.byId.get(opened.playerId)
  /* Friends of whoever is in hand light up. */
  const focus = heldPick ?? opened
  const relationTo = useRelationTo(focus?.playerId, bonds, squad.poolIds)

  const commands: PlayerCommands = {
    groupId,
    sessionId,
    teams,
    ...(onEdit
      ? {
          move(pick, target) {
            const edit = moved(teams, squad, pick, target)
            if (edit) onEdit(edit)
          },
          reorder(pick, teamId, index) {
            const edit = inserted(teams, squad, pick, teamId, index)
            if (edit) onEdit(edit)
          },
          share(pick, teamId) {
            const edit = sharedInto(teams, squad, pick, teamId)
            if (edit) onEdit(edit)
          },
        }
      : {}),
    ...(onAbsent
      ? {
          absent(pick) {
            onAbsent(pick.playerId)
          },
        }
      : {}),
    ...(onEditTies
      ? {
          ties(pick) {
            onEditTies(pick.playerId)
          },
        }
      : {}),
  }

  const adding: BoardAdding | undefined =
    givenAdding ??
    (onEdit
      ? {
          groups(column) {
            /* Into the people waiting: whoever is on a team, under it. */
            if (column === null) {
              return teams.flatMap((team) => {
                const people = cardsOf(team).flatMap((id) => {
                  const person = squad.byId.get(id)
                  return person ? [{ player: person.player, name: person.name }] : []
                })
                return people.length === 0
                  ? []
                  : [{ key: team.id, label: teamName(team), people, idle: true }]
              })
            }
            const people = waitingShown.flatMap((id) => {
              const person = squad.byId.get(id)
              return person ? [{ player: person.player, name: person.name }] : []
            })
            return [
              {
                key: 'waiting',
                label: intl.formatMessage({ id: 'board.add.waiting' }),
                people,
                idle: true,
              },
            ]
          },
          has(column) {
            return column === null
              ? teams.some((team) => cardsOf(team).length > 0)
              : waiting.length > 0
          },
          pick(playerId, column) {
            if (column === null) {
              const from = teams.find((team) => squadOf(team.lineup).includes(playerId))
              if (from) commands.move?.({ playerId, teamId: from.id }, { kind: 'waiting' })
              return
            }
            commands.move?.({ playerId, teamId: null }, { kind: 'team', teamId: column })
          },
        }
      : undefined)

  function factsOf(pick: BoardPick): CardFacts | undefined {
    const person = squad.byId.get(pick.playerId)
    if (!person) return undefined
    const lineup = teams.find((team) => team.id === pick.teamId)?.lineup
    const slot = lineup?.slots.indexOf(pick.playerId) ?? -1
    const mark = status?.ofPlayer.get(pick.playerId)
    return {
      /* A turn in the line is for who waits in it, in the order it is shown in. */
      ...(mark === undefined
        ? {}
        : {
            mark:
              pick.teamId === null && waitingOrder === 'confirmed'
                ? mark
                : { ...mark, turn: undefined },
          }),
      person,
      role: lineup && slot >= 0 ? rolesOf(lineup.formation)[slot] : undefined,
      benched: lineup?.bench.includes(pick.playerId) === true,
      shared: pick.teamId !== null && sharedIds.has(pick.playerId),
      relation: relationTo(pick.playerId),
    }
  }

  /** A column's cards, with the shadow where the dragged one would land. */
  function cardList(teamId: TeamId | null, all: readonly PlayerId[]): ReactNode {
    const shadowAt = cardDrop?.teamId === teamId ? cardDrop.index : undefined
    const source = heldPick?.teamId === teamId ? heldPick.playerId : undefined
    const column = teamId ?? waitingColumn
    const ids = inSight(column, all)
    const others = ids.filter((id) => id !== source)
    const hidden = all.length - ids.length
    return (
      <>
        <ColumnFilterCue
          filter={filterOf(column)}
          onClear={() => {
            setFilterOf(column, noColumnFilter)
          }}
        />
        {/* Nothing is reordered while dragging: shadows come and go inside the items. */}
        <ul
          data-scroll-y
          className="scroll-thin flex min-h-4 flex-col gap-2 px-2 pb-2 md:min-h-0 md:flex-1 md:overflow-y-auto"
        >
          {ids.map((playerId) => {
            const pick = { playerId, teamId }
            const facts = factsOf(pick)
            if (!facts) return null
            const isSource = playerId === source
            return (
              <li
                key={playerId}
                data-card={playerId}
                className={cn(
                  'flex shrink-0 flex-col gap-2',
                  isSource && (cardDrop ? 'hidden' : 'opacity-40'),
                )}
              >
                {!isSource && shadowAt === others.indexOf(playerId) ? <CardShadow /> : null}
                <PlayerCard
                  facts={facts}
                  testId={`board-player-${teamId ?? 'waiting'}-${playerId}`}
                  compare={{ groupId, sessionId }}
                  draggable={editable}
                  menu={
                    <PlayerMenu
                      pick={pick}
                      person={facts.person}
                      commands={commands}
                      onTrade={() => {
                        setOpenPick(pick)
                      }}
                    />
                  }
                  onOpen={() => {
                    /*
                     * A tap is to look at the player, beside the board; what can be done
                     * with them stays in the card's menu. Where nothing can show them
                     * beside it, the actions sheet still opens.
                     */
                    if (peek) peek(playerId)
                    else setOpenPick(pick)
                  }}
                  onPress={(event) => {
                    drag.press(event, { kind: 'card', pick })
                  }}
                />
              </li>
            )
          })}
          {shadowAt !== undefined && shadowAt >= others.length ? (
            <li>
              <CardShadow />
            </li>
          ) : null}
        </ul>
        {hidden === 0 ? null : (
          <p className="px-3 pb-2 text-xs text-text-muted" data-testid="board-hidden">
            <FormattedMessage id="board.filter.hidden" values={{ count: hidden }} />
          </p>
        )}
      </>
    )
  }

  const otherTeamIds = shownTeams.filter((team) => team.id !== heldTeamId).map((team) => team.id)
  const columnShadow = (
    <div aria-hidden="true" className={cn('h-80 shrink-0 rounded-2xl bg-drop', size.column)} />
  )
  const ghostFacts = heldPick && factsOf(heldPick)
  const ghostTeam = teams.find((team) => team.id === heldTeamId)

  return (
    <div
      className={cn('relative -mx-4 md:mx-0', fill && 'md:min-h-96 md:flex-1')}
      data-testid="team-board"
    >
      <div
        ref={board}
        data-scroll-x
        tabIndex={0}
        role="region"
        aria-label={intl.formatMessage({ id: 'board.teams' })}
        onPointerDown={pan}
        className={cn(
          'scroll-thin flex items-start gap-3 overflow-x-auto px-4 pt-5 pb-3 md:px-1',
          fill && 'md:absolute md:inset-0',
          zoomClass[zoom],
          held === undefined && 'snap-x snap-mandatory scroll-px-4 md:snap-none',
        )}
      >
        {/*
          One width always (C15.10): empty, one person or twenty, the column
          never grows, shrinks or makes the teams jump while someone is
          dragged in or out of it.
        */}
        {waiting.length > 0 || editable ? (
          <section
            data-column={waitingColumn}
            aria-label={intl.formatMessage({ id: 'board.waiting' })}
            data-testid="board-waiting"
            className={cn(
              columnClass,
              size.column,
              'md:max-h-full',
              cardDrop?.teamId === null && 'bg-drop',
            )}
          >
            <div className="flex items-start gap-1 pt-3 pr-2 pb-2 pl-3">
              <div className="min-w-0 flex-1 pt-1">
                <h3 className="font-display text-2xl leading-none uppercase">
                  <FormattedMessage id="board.waiting.count" values={{ count: waiting.length }} />
                </h3>
                {waiting.length === 0 ? (
                  <p className="mt-1 text-xs text-text-muted">
                    <FormattedMessage id="board.waiting.none" />
                  </p>
                ) : waitingOrder === 'confirmed' ? (
                  status?.waiting === undefined ? null : (
                    <p
                      className="mt-1 truncate text-xs text-text-muted"
                      data-testid="waiting-order"
                    >
                      <FormattedMessage id={status.waiting.label} />
                    </p>
                  )
                ) : (
                  <p className="mt-1 truncate text-xs text-text-muted" data-testid="waiting-order">
                    <FormattedMessage id={cardSortLabels[waitingOrder]} />
                  </p>
                )}
              </div>
              {waiting.length === 0 ? null : (
                <WaitingMenu
                  order={waitingOrder}
                  onOrderChange={setWaitingOrder}
                  ownLabel={status?.waiting?.label ?? waitingOrderLabel}
                  filter={filterOf(waitingColumn)}
                  onFilterChange={(filter) => {
                    setFilterOf(waitingColumn, filter)
                  }}
                />
              )}
            </div>
            {cardList(null, waitingShown)}
            {adding === undefined || !addingOffers(adding, null) ? null : (
              <div className="p-1">
                <ColumnAdd
                  groups={() => adding.groups(null)}
                  onPick={(playerId) => {
                    adding.pick(playerId, null)
                  }}
                  onCreate={newPlayerIn(adding, null)}
                  buttonClass={footerClass}
                  testId="add-player-waiting"
                />
              </div>
            )}
            {onParticipants ? (
              <div className="p-1">
                <button
                  type="button"
                  data-testid="board-participants"
                  onClick={onParticipants}
                  className={footerClass}
                >
                  <UserPlus aria-hidden="true" className="size-4" />
                  <FormattedMessage id="board.participants" />
                </button>
              </div>
            ) : null}
          </section>
        ) : null}

        {shownTeams.map((team) => {
          const members = squadOf(team.lineup)
          const friendsHere = heldPick
            ? members.filter(
                (id) =>
                  id !== heldPick.playerId && relationOf(bonds, heldPick.playerId, id) === 'friend',
              ).length
            : 0
          return (
            <Fragment key={team.id}>
              {teamDrop && otherTeamIds[teamDrop.index] === team.id ? columnShadow : null}
              <section
                data-column={team.id}
                aria-label={teamName(team)}
                data-testid={`team-${team.id}`}
                className={cn(
                  columnClass,
                  size.column,
                  'md:max-h-full',
                  pinnedId === team.id && 'md:sticky md:left-0 md:z-10 md:shadow-lg',
                  team.id === heldTeamId && (teamDrop ? 'hidden' : 'opacity-40'),
                )}
              >
                <div
                  className={cn('drag-source shrink-0', editable && 'cursor-grab')}
                  data-testid={`team-head-${team.id}`}
                  onPointerDown={(event) => {
                    if (editable) drag.press(event, { kind: 'team', teamId: team.id })
                  }}
                >
                  <TeamHeader
                    team={team}
                    teams={teams}
                    squad={squad}
                    place={place}
                    groupId={groupId}
                    pinned={pinnedId === team.id}
                    onPin={() => {
                      setPinnedId(pinnedId === team.id ? undefined : team.id)
                    }}
                    onEdit={onEdit}
                    onDuplicate={onDuplicate}
                    bench={bench}
                    status={status?.ofTeam.get(team.id)}
                    filter={filterOf(team.id)}
                    onFilter={(filter) => {
                      setFilterOf(team.id, filter)
                    }}
                  />
                </div>
                {friendsHere === 0 ? null : (
                  <p className="px-2 pb-2 text-xs font-semibold text-positive">
                    <FormattedMessage id="board.move.friends" values={{ count: friendsHere }} />
                  </p>
                )}
                {cardList(team.id, cardsOf(team))}
                {adding === undefined || !addingOffers(adding, team.id) ? null : (
                  <div className="p-1">
                    <ColumnAdd
                      groups={() => adding.groups(team.id)}
                      onPick={(playerId) => {
                        adding.pick(playerId, team.id)
                      }}
                      onCreate={newPlayerIn(adding, team.id)}
                      buttonClass={footerClass}
                      testId={`add-player-${team.id}`}
                    />
                  </div>
                )}
              </section>
            </Fragment>
          )
        })}
        {teamDrop && teamDrop.index >= otherTeamIds.length ? columnShadow : null}

        {onAddTeam ? (
          <button
            type="button"
            data-testid="teams-add"
            className="flex min-h-14 w-52 shrink-0 snap-start items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border text-sm font-semibold hover:bg-surface-muted"
            onClick={onAddTeam}
          >
            <Plus aria-hidden="true" className="size-4" />
            <FormattedMessage id="teams.add" />
          </button>
        ) : null}
      </div>

      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={openedPerson !== undefined}
        onOpenChange={(open) => {
          if (!open) setOpenPick(undefined)
        }}
        title={openedPerson?.name ?? ''}
      >
        {opened && openedPerson ? (
          <div className="flex flex-col gap-4" data-testid="board-selection">
            <PlayerFacts person={openedPerson} teams={teams} bonds={bonds} />
            <PlayerPanelActions
              pick={opened}
              person={openedPerson}
              commands={commands}
              nameFor={(pick) => nameOf(squad, pick.playerId)}
              onDone={() => {
                setOpenPick(undefined)
              }}
            />
          </div>
        ) : null}
      </Sheet>

      {ghostFacts ? (
        <DragGhost ghostRef={drag.ghostRef} tilted>
          <CardGhost {...ghostFacts} />
        </DragGhost>
      ) : null}
      {ghostTeam ? (
        <DragGhost ghostRef={drag.ghostRef} tilted>
          <div
            className={cn(
              'rounded-2xl bg-surface-muted p-3 font-display text-2xl uppercase shadow-xl',
              size.column,
            )}
          >
            {teamName(ghostTeam)}
          </div>
        </DragGhost>
      ) : null}
    </div>
  )
}
