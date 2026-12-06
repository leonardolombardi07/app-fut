import {
  Position,
  cardsOf,
  insertCard,
  moveTeam,
  movePlayer,
  sharePlayer,
  type BoardPick,
  type BoardTarget,
  type BoardTeam,
  freePaletteEntry,
  paletteColours,
  type Lineup,
  type MediaFileId,
  type Spot,
  placeAt,
  goalDepth,
  type PlayerId,
  type TeamId,
  sameColours,
  type TeamColours,
  type TeamSheet,
  givenName,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { type IntlShape } from 'react-intl'
import { type ChangeLabel } from '@/lib/data'
import { type TeamNamer } from '@/lib/team-label'
import { nameOf, type Squad } from '../use-squad'
import { levelOf } from './board-state'

/*
 * Every edit of teams as the next teams and what to call it in the history.
 * The board, its menus and the team page all come through here.
 */

export type Edit<Team extends TeamSheet = BoardTeam> = { teams: Team[]; label: ChangeLabel }

function isKeeper(squad: Squad, pick: BoardPick): boolean {
  return squad.byId.get(pick.playerId)?.position === 'goalkeeper'
}

function teamName(name: TeamNamer, teams: readonly TeamSheet[], teamId: TeamId): string {
  const team = teams.find((row) => row.id === teamId)
  return team === undefined ? '' : name(team)
}

function moveLabel(
  name: TeamNamer,
  teams: readonly TeamSheet[],
  squad: Squad,
  pick: BoardPick,
  target: BoardTarget,
): ChangeLabel {
  const player = nameOf(squad, pick.playerId)
  if (target.kind === 'waiting') return { id: 'change.team.waiting', values: { name: player } }
  if (target.kind === 'player') {
    return {
      id: 'change.team.trade',
      values: { a: player, b: nameOf(squad, target.pick.playerId) },
    }
  }
  return target.teamId === pick.teamId
    ? { id: 'change.team.position', values: { name: player } }
    : {
        id: 'change.team.move',
        values: { name: player, team: teamName(name, teams, target.teamId) },
      }
}

/** A player moved to a target. `undefined` when that changes nothing. */
export function moved<Team extends TeamSheet>(
  name: TeamNamer,
  teams: Team[],
  squad: Squad,
  pick: BoardPick,
  target: BoardTarget,
): Edit<Team> | undefined {
  const next = movePlayer(teams, pick, target, { keeper: isKeeper(squad, pick) })
  return next === teams
    ? undefined
    : { teams: next, label: moveLabel(name, teams, squad, pick, target) }
}

/**
 * A player put at a spot on a team's half. Someone from elsewhere (the bench,
 * another team, the waiting list) joins the team first, as a drop on the team
 * would, and then stands there: one edit, one step of undo. The formation is
 * read again from where people stand. `undefined` when nothing changes or the
 * spot would crowd a line past what a pitch can draw.
 */
export function placed<Team extends TeamSheet>(
  name: TeamNamer,
  teams: Team[],
  squad: Squad,
  pick: BoardPick,
  teamId: TeamId,
  spot: Spot,
): Edit<Team> | undefined {
  const own = teams.find((team) => team.id === teamId)
  if (!own) return undefined
  /* Off the pitch: into a free place, else into the team as a drop on it would. */
  const inGoal = spot.y < goalDepth
  const outfield = own.lineup.slots.findIndex((id, index) => index > 0 && id === null)
  const free =
    inGoal && own.lineup.slots[0] === null
      ? 0
      : outfield >= 0
        ? outfield
        : own.lineup.slots.indexOf(null)
  const joined = own.lineup.slots.includes(pick.playerId)
    ? teams
    : moved(
        name,
        teams,
        squad,
        pick,
        free >= 0 ? { kind: 'slot', teamId, index: free } : { kind: 'team', teamId },
      )?.teams
  const team = joined?.find((row) => row.id === teamId)
  const index = team?.lineup.slots.indexOf(pick.playerId) ?? -1
  if (!joined || !team || index < 0) return undefined
  const lineup = placeAt(team.lineup, index, spot)
  if (!lineup) return undefined
  return {
    teams: joined.map((row) => (row.id === teamId ? { ...row, lineup } : row)),
    label: { id: 'change.team.position', values: { name: nameOf(squad, pick.playerId) } },
  }
}

/** A card dropped among a team's cards. */
export function inserted(
  name: TeamNamer,
  teams: BoardTeam[],
  squad: Squad,
  pick: BoardPick,
  teamId: TeamId,
  index: number,
): Edit | undefined {
  const next = insertCard(teams, pick, teamId, index, { keeper: isKeeper(squad, pick) })
  if (next === teams) return undefined
  const label: ChangeLabel =
    pick.teamId === teamId
      ? { id: 'change.team.reorder' }
      : moveLabel(name, teams, squad, pick, { kind: 'team', teamId })
  return { teams: next, label }
}

/** Also in another team, staying in their own: the floating goalkeeper. */
export function shared(
  name: TeamNamer,
  teams: BoardTeam[],
  squad: Squad,
  pick: BoardPick,
  teamId: TeamId,
): Edit | undefined {
  const next = sharePlayer(teams, pick.playerId, teamId, { keeper: isKeeper(squad, pick) })
  if (next === teams) return undefined
  const values = { name: nameOf(squad, pick.playerId), team: teamName(name, teams, teamId) }
  return { teams: next, label: { id: 'change.team.share', values } }
}

/** A new name; a blank one clears it, and the team is called by its place again. */
export function renamed<Team extends TeamSheet>(
  name: TeamNamer,
  teams: Team[],
  team: Team,
  text: string,
): Edit<Team> | undefined {
  const given = givenName(text)
  if (given === team.name) return undefined
  function rename(row: Team): Team {
    const next: Team = { ...row }
    if (given === undefined) delete next.name
    else next.name = given
    return next
  }
  return {
    teams: teams.map((row) => (row.id === team.id ? rename(row) : row)),
    label: { id: 'change.team.edit', values: { team: given ?? name({ id: team.id }) } },
  }
}

/**
 * How a new team starts: the first palette colour no team wears, and that
 * colour's name, so the board tells teams apart before anyone picks. Past the
 * palette a colour comes round again, and the team has no name: it is called
 * by its place (`team-label.ts`), never by a stored "Time 9".
 */
export function newTeamLook(
  intl: IntlShape,
  teams: readonly TeamSheet[],
): { name?: string; colours: TeamColours } {
  const entry = freePaletteEntry(teams)
  const colours = paletteColours(entry)
  const worn = teams.some((team) => team.colours?.[0] === entry.colour)
  return worn ? { colours } : { name: intl.formatMessage({ id: `colour.${entry.name}` }), colours }
}

/** Colours picked for a team, primary first, or `undefined` for none of its own. */
export function painted<Team extends TeamSheet>(
  name: TeamNamer,
  teams: Team[],
  team: Team,
  colours: TeamColours | undefined,
): Edit<Team> | undefined {
  if (sameColours(colours, team.colours)) return undefined
  function paint(row: Team): Team {
    const next: Team = { ...row }
    if (colours === undefined) delete next.colours
    else next.colours = colours
    return next
  }
  return {
    teams: teams.map((row) => (row.id === team.id ? paint(row) : row)),
    label: { id: 'change.team.colour', values: { team: name(team) } },
  }
}

/** A team's own picture, or `undefined` for none: its abbreviation on its colours. */
export function pictured<Team extends TeamSheet>(
  name: TeamNamer,
  teams: Team[],
  team: Team,
  avatar: MediaFileId | undefined,
): Edit<Team> | undefined {
  if (avatar === team.avatar) return undefined
  function picture(row: Team): Team {
    const next: Team = { ...row }
    if (avatar === undefined) delete next.avatar
    else next.avatar = avatar
    return next
  }
  return {
    teams: teams.map((row) => (row.id === team.id ? picture(row) : row)),
    label: { id: 'change.team.avatar', values: { team: name(team) } },
  }
}

/** A team's size or formations, as a whole new version of it. */
export function reformed<Team extends TeamSheet>(
  name: TeamNamer,
  teams: Team[],
  next: Team,
): Edit<Team> {
  return {
    teams: teams.map((row) => (row.id === next.id ? next : row)),
    label: { id: 'change.team.formation', values: { team: name(next) } },
  }
}

/** A team's size or formation. */
export function reshaped<Team extends TeamSheet>(
  name: TeamNamer,
  teams: Team[],
  team: Team,
  lineup: Lineup,
): Edit<Team> {
  return {
    teams: teams.map((row) => (row.id === team.id ? { ...row, lineup } : row)),
    label: { id: 'change.team.formation', values: { team: name(team) } },
  }
}

/** Ways to order a column's cards, as Trello sorts a list. */
export const cardSorts = ['ratingUp', 'ratingDown', 'defenceFirst', 'attackFirst', 'name'] as const
export type CardSort = (typeof cardSorts)[number]

export const cardSortLabels: Record<CardSort, MessageKey> = {
  ratingUp: 'board.sort.ratingUp',
  ratingDown: 'board.sort.ratingDown',
  defenceFirst: 'board.sort.defenceFirst',
  attackFirst: 'board.sort.attackFirst',
  name: 'board.sort.name',
}

/** Where on the pitch, from the goal out. Someone unknown goes last. */
const pitchOrder = new Map(Position.options.map((position, index) => [position, index]))

/**
 * How two cards compare under a sort. An unknown score is last whichever way
 * the scores run; ties go by name.
 */
function cardComparer(
  intl: IntlShape,
  squad: Squad,
  sort: CardSort,
): (a: PlayerId, b: PlayerId) => number {
  const collator = new Intl.Collator(intl.locale)
  return function compare(a, b) {
    const one = squad.byId.get(a)
    const two = squad.byId.get(b)
    const byName = collator.compare(one?.name ?? '', two?.name ?? '')
    if (sort === 'name') return byName
    if (sort === 'ratingUp' || sort === 'ratingDown') {
      const x = one?.score ?? null
      const y = two?.score ?? null
      if (x === null || y === null) return x === y ? byName : x === null ? 1 : -1
      return (sort === 'ratingUp' ? x - y : y - x) || byName
    }
    const last = Position.options.length
    const x = one?.position === undefined ? last : (pitchOrder.get(one.position) ?? last)
    const y = two?.position === undefined ? last : (pitchOrder.get(two.position) ?? last)
    return (sort === 'defenceFirst' ? x - y : y - x) || byName
  }
}

/**
 * People in a sort's order, for a column with no stored order of its own:
 * the people waiting, sorted only for whoever looks.
 */
export function sortedIds(
  intl: IntlShape,
  squad: Squad,
  sort: CardSort,
  ids: readonly PlayerId[],
): PlayerId[] {
  return [...ids].sort(cardComparer(intl, squad, sort))
}

/** A team with its cards in a sort's order, or the same team when they already are. */
function inOrder(team: BoardTeam, compare: (a: PlayerId, b: PlayerId) => number): BoardTeam {
  const cards = cardsOf(team)
  const cardOrder = [...cards].sort(compare)
  return cardOrder.every((id, index) => id === cards[index]) ? team : { ...team, cardOrder }
}

/**
 * A team's cards in a new order, once: later cards land where they are
 * dropped. Only the order of the cards changes, never anyone's position.
 */
export function sorted(
  intl: IntlShape,
  name: TeamNamer,
  teams: BoardTeam[],
  team: BoardTeam,
  squad: Squad,
  sort: CardSort,
): Edit | undefined {
  const next = inOrder(team, cardComparer(intl, squad, sort))
  if (next === team) return undefined
  return {
    teams: teams.map((row) => (row.id === team.id ? next : row)),
    label: { id: 'change.team.sort', values: { team: name(team) } },
  }
}

/** Every team's cards in a sort's order, as one step of undo. */
export function sortedAll(
  intl: IntlShape,
  teams: BoardTeam[],
  squad: Squad,
  sort: CardSort,
): Edit | undefined {
  const compare = cardComparer(intl, squad, sort)
  const next = teams.map((team) => inOrder(team, compare))
  if (next.every((team, index) => team === teams[index])) return undefined
  return { teams: next, label: { id: 'change.team.sortAll' } }
}

/** Ways to order the teams themselves, from the board's header. */
export const teamSorts = ['ratingDown', 'ratingUp', 'name'] as const
export type TeamSort = (typeof teamSorts)[number]

export const teamSortLabels: Record<TeamSort, MessageKey> = {
  ratingDown: 'board.sortTeams.ratingDown',
  ratingUp: 'board.sortTeams.ratingUp',
  name: 'board.sort.name',
}

/**
 * The teams in a sort's order, as moving columns by hand would leave them:
 * `order` from 0. By the average the header shows; a team with nobody has
 * none and goes last; ties keep the order they had. `undefined` when they
 * already are in that order.
 */
export function sortedTeams(
  intl: IntlShape,
  name: TeamNamer,
  teams: BoardTeam[],
  squad: Squad,
  sort: TeamSort,
): Edit | undefined {
  const collator = new Intl.Collator(intl.locale, { numeric: true })
  const current = [...teams].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  const rank = new Map(current.map((team, index) => [team.id, index]))
  const averages = new Map(teams.map((team) => [team.id, levelOf(team.lineup, squad).average]))
  function compare(a: BoardTeam, b: BoardTeam): number {
    const kept = (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0)
    if (sort === 'name') return collator.compare(name(a), name(b)) || kept
    const x = averages.get(a.id) ?? null
    const y = averages.get(b.id) ?? null
    if (x === null || y === null) return x === y ? kept : x === null ? 1 : -1
    return (sort === 'ratingDown' ? y - x : x - y) || kept
  }
  const next = [...current].sort(compare)
  if (next.every((team, index) => team === current[index] && team.order === index)) {
    return undefined
  }
  const order = new Map(next.map((team, index) => [team.id, index]))
  return {
    teams: teams.map((team) => {
      const at = order.get(team.id) ?? team.order
      return at === team.order ? team : { ...team, order: at }
    }),
    label: { id: 'change.team.sortTeams' },
  }
}

/**
 * Another team of the same shape, right after this one, in the next free
 * colour. Its places start empty: only a goalkeeper may be in two teams.
 */
export function duplicated(
  intl: IntlShape,
  name: TeamNamer,
  teams: BoardTeam[],
  team: BoardTeam,
  id: TeamId,
): Edit {
  const copy: BoardTeam = {
    id,
    ...newTeamLook(intl, teams),
    lineup: {
      formation: [...team.lineup.formation],
      slots: team.lineup.slots.map(() => null),
      bench: [],
    },
    order: Math.min(99, Math.max(-1, ...teams.map((row) => row.order)) + 1),
    cardOrder: [],
  }
  const index = teams.findIndex((row) => row.id === team.id)
  return {
    teams: moveTeam([...teams, copy], id, index + 1),
    label: { id: 'change.team.duplicate', values: { team: name(team) } },
  }
}

/** Everyone in a team back to waiting. `undefined` when it is empty already. */
export function emptied(name: TeamNamer, teams: BoardTeam[], team: BoardTeam): Edit | undefined {
  if (team.lineup.slots.every((id) => id === null) && team.lineup.bench.length === 0) {
    return undefined
  }
  return {
    teams: teams.map((row) =>
      row.id === team.id
        ? {
            ...row,
            lineup: { ...row.lineup, slots: row.lineup.slots.map(() => null), bench: [] },
            cardOrder: [],
          }
        : row,
    ),
    label: { id: 'change.team.empty', values: { team: name(team) } },
  }
}
