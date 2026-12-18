import { type CommandData, type Row } from './contract'
import { type PlayerId, type TeamId, type VenueId } from './ids'
import { squadOf, withoutPlayers, type Lineup } from './lineup'
import { sideOf } from './match'
import { matchPlaceAt } from './place'
import { matchTeamSize } from './play'
import { reinforcementsOf } from './reinforcement'
import { goalTargetOf, rotationRulesOf, type GoalTarget } from './rotation-rules'
import { type TeamSheet } from './session'
import { resizeTeam } from './team-formations'
import { TeamSize } from './team-size'
import { sessionTeamOrdinal } from './team-label'

/*
 * What starting a session's game writes (`startSessionMatch`), as rows: the
 * one rule the API applies after its checks and the device lays over its
 * rows at the tap, so a game started with no connection shows exactly as it
 * will be stored (architecture.md section 9). Pure: the day's rows in, the
 * rows written out; whether it may start at all is the handler's to say.
 */

/**
 * The rows of one day a start reads: its session, its group, its board's
 * teams, its games, and the venues of its places (a game on another court
 * of the day is played at that court's size, `matchTeamSize`).
 */
export type DayToStart = {
  session: Row<'sessions'>
  group: Row<'groups'> | undefined
  teams: readonly Row<'teams'>[]
  matches: readonly Row<'matches'>[]
  venues: readonly Pick<Row<'venues'>, 'id' | 'courts'>[]
}

/** The venues a day's games may be played at: its own first, then those of its places. */
export function dayVenueIds(session: Row<'sessions'>): VenueId[] {
  const uses = (session.places ?? []).map((use) => use.venueId)
  return [...new Set([session.venueId, ...uses])]
}

/**
 * The number of goals the day's next game is played to by its rules: the
 * first game's own while no game of the day was played (one thrown away
 * does not count).
 */
export function nextGoalTarget(day: DayToStart): GoalTarget | undefined {
  const first = !day.matches.some(
    (match) =>
      match.status !== 'discarded' &&
      match.context.kind === 'session' &&
      match.context.sessionId === day.session.id,
  )
  return goalTargetOf(rotationRulesOf(day.session, day.group), first)
}

/** Every row a start writes: the game, the day once it goes live, and the teams a mix moves. */
export type StartWritten = {
  match: Row<'matches'>
  /** The day, when the start makes it live; absent when it already was. */
  session: Row<'sessions'> | undefined
  /** The board's teams changed by `keepAsTeams`, as they stand after it. */
  teams: Row<'teams'>[]
}

/** The size a day's game is stamped with where it is played (`matchTeamSize`). */
export function sessionMatchSize(
  input: Pick<CommandData<'startSessionMatch'>, 'place'>,
  day: Pick<DayToStart, 'session' | 'venues'>,
): TeamSize {
  const { session } = day
  const place = input.place ?? matchPlaceAt(session.venueId, session.courtId)
  return matchTeamSize(session, place, day.venues)
}

/**
 * A day's game as both a start and a game entered afterwards make it: who
 * played, where, at what size, and its sides.
 */
export function sessionMatchOf(
  input: Pick<CommandData<'startSessionMatch'>, 'matchId' | 'home' | 'away' | 'place'>,
  day: Pick<DayToStart, 'session' | 'teams' | 'venues'>,
): Omit<Row<'matches'>, 'status'> {
  const { session } = day
  const { home, away } = input
  const board = day.teams.filter((team) => team.sessionId === session.id)
  /* A team new to the board joins it after the others, as `keepAsTeams` puts it there. */
  const last = Math.max(-1, ...board.map((team) => team.order))
  const placed = [
    ...board,
    ...[home, away]
      .filter((team) => !board.some((row) => row.id === team.id))
      .map((team, index) => ({ id: team.id, order: last + 1 + index })),
  ]
  const place = input.place ?? matchPlaceAt(session.venueId, session.courtId)
  return {
    id: input.matchId,
    context: {
      kind: 'session',
      sessionId: session.id,
      place,
      playersPerTeam: sessionMatchSize(input, day),
      sides: {
        home: sideOf(home, sessionTeamOrdinal(placed, home.id)),
        away: sideOf(away, sessionTeamOrdinal(placed, away.id)),
      },
    },
    homeTeamId: home.id,
    awayTeamId: away.id,
  }
}

export function sessionMatchStarted(
  input: CommandData<'startSessionMatch'>,
  day: DayToStart,
): StartWritten {
  const { session } = day
  const game = sessionMatchOf(input, day)
  const goalLimit =
    input.goalLimit === undefined ? nextGoalTarget(day) : (input.goalLimit ?? undefined)
  const context =
    game.context.kind === 'session' && goalLimit !== undefined
      ? { ...game.context, goalLimit }
      : game.context
  return {
    match: { ...game, context, status: 'live', startedAt: input.at },
    session: session.status === 'scheduled' ? { ...session, status: 'live' } : undefined,
    teams: input.keepAsTeams
      ? teamsAfterMix(
          day.teams.filter((team) => team.sessionId === session.id),
          input.home,
          input.away,
          session.id,
          session.keepers,
        )
      : [],
  }
}

/**
 * After a mix the day's teams follow the lineups: whoever joined leaves their
 * old team, and the two teams become what was played. `board` is the day's
 * teams; what comes back is every team written, as it stands after.
 */
export function teamsAfterMix(
  board: readonly Row<'teams'>[],
  home: TeamSheet,
  away: TeamSheet,
  sessionId: Row<'sessions'>['id'],
  keepers: readonly PlayerId[] = [],
): Row<'teams'>[] {
  const now = new Map<TeamId, Row<'teams'>>(board.map((team) => [team.id, team]))
  /* A shared goalkeeper played the match for a side, never joins its team: the goal stays theirs. */
  const shared = new Set(keepers)
  function ownLineup(lineup: Lineup): Lineup {
    if (shared.size === 0) return lineup
    return {
      ...lineup,
      slots: lineup.slots.map((id) => (id !== null && shared.has(id) ? null : id)),
      bench: lineup.bench.filter((id) => !shared.has(id)),
    }
  }
  const written = new Map<TeamId, Row<'teams'>>()
  const moved = new Set(
    [...squadOf(home.lineup), ...squadOf(away.lineup)].filter((id) => !keepers.includes(id)),
  )
  for (const team of board) {
    if (team.id === home.id || team.id === away.id) continue
    if (!squadOf(team.lineup).some((id) => moved.has(id))) continue
    const left = { ...team, lineup: withoutPlayers(team.lineup, moved) }
    now.set(team.id, left)
    written.set(team.id, left)
  }
  for (const team of [home, away]) {
    const row = now.get(team.id)
    const size = TeamSize.safeParse(team.lineup.slots.length)
    /* Lined up at another size, the team keeps what it kept for the size it leaves (`resizeTeam`). */
    const kept =
      row === undefined || !size.success || row.lineup.slots.length === size.data
        ? row?.formations
        : resizeTeam(row, size.data).formations
    /* A team keeps its own colours: a match's own (other shirts in a clash) never follow it back. */
    const colours = row ? row.colours : team.colours
    const avatar = row ? row.avatar : team.avatar
    const after: Row<'teams'> = {
      id: team.id,
      ...(team.name === undefined ? {} : { name: team.name }),
      ...(colours === undefined ? {} : { colours }),
      ...(avatar === undefined ? {} : { avatar }),
      /* A match plays the lineup in use; the formations kept beside it stay the team's. */
      ...(kept === undefined ? {} : { formations: kept }),
      lineup: ownLineup(team.lineup),
      /* Reforcos the team carried stay marked while they stay in it. */
      ...(reinforcementsOf(team).length === 0 ? {} : { reinforcements: reinforcementsOf(team) }),
      sessionId,
      /* A mix keeps the column where it was. */
      order: row?.order ?? Math.max(-1, ...[...now.values()].map((other) => other.order)) + 1,
      cardOrder: row?.cardOrder ?? [],
    }
    now.set(team.id, after)
    written.set(team.id, after)
  }
  return [...written.values()]
}
