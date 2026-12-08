import { type PlayerId, type TeamId } from './ids'
import { promoteBench, squadOf, withoutPlayers, type Lineup } from './lineup'
import { positionsOf } from './pitch-zones'
import { placeCost, type PlaysAt } from './position-distance'
import { type BoardTeam, type TeamSheet } from './session'

/*
 * The moves of the team board, as pure functions. Dragging, tapping and the
 * keyboard all end in one of these, so they cannot behave differently. A move
 * that would put someone twice in one team changes nothing and returns the
 * same array.
 */

/** Where the player being moved comes from. `null` is waiting, outside every team. */
export type BoardPick = { playerId: PlayerId; teamId: TeamId | null }

export type BoardTarget =
  | { kind: 'waiting' }
  | { kind: 'team'; teamId: TeamId }
  | { kind: 'bench'; teamId: TeamId }
  | { kind: 'slot'; teamId: TeamId; index: number }
  /** Onto another player: the two trade places. */
  | { kind: 'player'; pick: BoardPick }

function replace(lineup: Lineup, from: PlayerId, to: PlayerId): Lineup {
  return {
    ...lineup,
    slots: lineup.slots.map((id) => (id === from ? to : id)),
    bench: lineup.bench.map((id) => (id === from ? to : id)),
  }
}

/** Who is joining: a goalkeeper takes an empty goal, and where they play picks their place. */
export type Joining = { keeper?: boolean; plays?: PlaysAt }

/**
 * Put someone in the free outfield place that suits them best
 * (`position-distance.ts`), else the goal, else the bench. A goalkeeper takes
 * an empty goal first.
 */
function join(lineup: Lineup, playerId: PlayerId, joining: Joining): Lineup {
  const slots = [...lineup.slots]
  const positions = joining.plays === undefined ? undefined : positionsOf(lineup)
  let field = -1
  let best = Number.POSITIVE_INFINITY
  slots.forEach((id, index) => {
    if (index === 0 || id !== null) return
    const position = positions?.[index]
    const cost =
      joining.plays === undefined || position === undefined ? 0 : placeCost(joining.plays, position)
    if (cost < best) {
      best = cost
      field = index
    }
  })
  const free =
    joining.keeper === true && slots[0] === null ? 0 : field >= 0 ? field : slots.indexOf(null)
  if (free < 0) return { ...lineup, bench: [...lineup.bench, playerId] }
  slots[free] = playerId
  return { ...lineup, slots }
}

function trade<Team extends TeamSheet>(teams: Team[], a: BoardPick, b: BoardPick): Team[] {
  if (a.playerId === b.playerId) return teams
  if (a.teamId === b.teamId) {
    if (a.teamId === null) return teams
    /* Both in one team: trade places, through one mapping so neither is lost. */
    function swapped(id: PlayerId): PlayerId {
      return id === a.playerId ? b.playerId : id === b.playerId ? a.playerId : id
    }
    return teams.map((team) =>
      team.id === a.teamId
        ? {
            ...team,
            lineup: {
              ...team.lineup,
              slots: team.lineup.slots.map((id) => (id === null ? null : swapped(id))),
              bench: team.lineup.bench.map(swapped),
            },
          }
        : team,
    )
  }
  const clash = teams.some(
    (team) =>
      (team.id === a.teamId && squadOf(team.lineup).includes(b.playerId)) ||
      (team.id === b.teamId && squadOf(team.lineup).includes(a.playerId)),
  )
  if (clash) return teams
  return teams.map((team) =>
    team.id === a.teamId
      ? { ...team, lineup: replace(team.lineup, a.playerId, b.playerId) }
      : team.id === b.teamId
        ? { ...team, lineup: replace(team.lineup, b.playerId, a.playerId) }
        : team,
  )
}

export function movePlayer<Team extends TeamSheet>(
  teams: Team[],
  pick: BoardPick,
  target: BoardTarget,
  options: Joining = {},
): Team[] {
  if (target.kind === 'player') return trade(teams, pick, target.pick)

  const { playerId } = pick
  const leaving = new Set([playerId])
  if (target.kind === 'waiting') {
    if (pick.teamId === null) return teams
    return teams.map((team) =>
      team.id === pick.teamId ? { ...team, lineup: withoutPlayers(team.lineup, leaving) } : team,
    )
  }

  const destination = teams.find((team) => team.id === target.teamId)
  if (!destination) return teams
  const sameTeam = pick.teamId === destination.id
  if (!sameTeam && squadOf(destination.lineup).includes(playerId)) return teams

  let lineup = destination.lineup
  if (target.kind === 'slot') {
    const occupant = lineup.slots[target.index]
    if (occupant === undefined) return teams
    if (occupant !== null) {
      return trade(teams, pick, { playerId: occupant, teamId: destination.id })
    }
    const slots = lineup.slots.map((id) => (id === playerId ? null : id))
    slots[target.index] = playerId
    lineup = { ...lineup, slots, bench: lineup.bench.filter((id) => id !== playerId) }
  } else if (target.kind === 'bench') {
    if (lineup.bench.includes(playerId)) return teams
    lineup = {
      ...lineup,
      slots: lineup.slots.map((id) => (id === playerId ? null : id)),
      bench: [...lineup.bench, playerId],
    }
  } else {
    if (sameTeam) return teams
    lineup = join(lineup, playerId, options)
  }

  return teams.map((team) =>
    team.id === destination.id
      ? { ...team, lineup }
      : team.id === pick.teamId
        ? { ...team, lineup: promoteBench(withoutPlayers(team.lineup, leaving)) }
        : team,
  )
}

/** Also put someone in another team, keeping them where they are: the shared goalkeeper. */
export function sharePlayer<Team extends TeamSheet>(
  teams: Team[],
  playerId: PlayerId,
  teamId: TeamId,
  options: Joining = {},
): Team[] {
  return movePlayer(teams, { playerId, teamId: null }, { kind: 'team', teamId }, options)
}

/** A team's cards, in their order. Someone the order does not know goes last. */
export function cardsOf(team: Pick<BoardTeam, 'lineup' | 'cardOrder'>): PlayerId[] {
  const place = new Map(team.cardOrder.map((id, index) => [id, index]))
  const last = team.cardOrder.length
  return squadOf(team.lineup).sort((a, b) => (place.get(a) ?? last) - (place.get(b) ?? last))
}

/**
 * A card dropped between two others. `index` is its place among the team's
 * other cards. Within a team it reorders and nobody changes position; across
 * teams the player joins (a free place, else the bench) and the card lands
 * where it was dropped.
 */
export function insertCard(
  teams: BoardTeam[],
  pick: BoardPick,
  teamId: TeamId,
  index: number,
  options: Joining = {},
): BoardTeam[] {
  const moved =
    pick.teamId === teamId ? teams : movePlayer(teams, pick, { kind: 'team', teamId }, options)
  if (pick.teamId !== teamId && moved === teams) return teams
  const team = moved.find((row) => row.id === teamId)
  const original = teams.find((row) => row.id === teamId)
  if (!team || !original || !squadOf(team.lineup).includes(pick.playerId)) return teams

  /* From the order as it was on screen, before joining rearranged anything. */
  const cardOrder = cardsOf(original).filter((id) => id !== pick.playerId)
  cardOrder.splice(Math.max(0, Math.min(index, cardOrder.length)), 0, pick.playerId)
  if (moved === teams && cardsOf(original).every((id, place) => id === cardOrder[place])) {
    return teams
  }
  return moved.map((row) => (row.id === teamId ? { ...row, cardOrder } : row))
}

/** A column dropped at `index` among the others. The result is in board order. */
export function moveTeam(teams: BoardTeam[], teamId: TeamId, index: number): BoardTeam[] {
  const ordered = [...teams].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  const team = ordered.find((row) => row.id === teamId)
  if (!team) return teams
  const next = ordered.filter((row) => row.id !== teamId)
  next.splice(Math.max(0, Math.min(index, next.length)), 0, team)
  if (next.every((row, place) => row === ordered[place] && row.order === place)) return teams
  return next.map((row, order) => (row.order === order ? row : { ...row, order }))
}

/** Those of `pool` who are in no team, in the pool's order. */
export function waitingOf(
  teams: readonly Pick<TeamSheet, 'lineup'>[],
  pool: readonly PlayerId[],
): PlayerId[] {
  const placed = new Set(teams.flatMap((team) => squadOf(team.lineup)))
  return pool.filter((id) => !placed.has(id))
}
