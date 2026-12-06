import { matchResultOf } from './decider'
import { stableHash } from './hash'
import { type PlayerId, type TeamId } from './ids'
import { squadOf } from './lineup'
import {
  participantsOf,
  scoreOf,
  sideNow,
  sideStart,
  type Match,
  type MatchEvent,
  type Score,
  type Side,
  type SideSheet,
} from './match'
import { reinforcementsOf } from './reinforcement'
import { type PlayedMatch, type RotationInput } from './rotation'
import { type TeamSheet } from './session'

/*
 * The day's line: who is on the pitch, who comes in next and who is outside,
 * in the order they deserve a place (architecture.md section 18, "The day's
 * line"). All of it is read from the matches' own sides and the board of now;
 * nothing here is stored. On a day with no lineups (score only) none of it
 * exists and every function returns empty.
 */

export type Activity = {
  /** Matches played, of those given. */
  games: number
  /** The index of the last one played. */
  last: number
}

/** Who played which of these matches, oldest first. */
export function activityOf(played: readonly PlayedMatch[]): Map<PlayerId, Activity> {
  const activity = new Map<PlayerId, Activity>()
  played.forEach(({ match, events }, index) => {
    const { home, away } = participantsOf(match, events)
    for (const id of new Set([...home, ...away])) {
      activity.set(id, { games: (activity.get(id)?.games ?? 0) + 1, last: index })
    }
  })
  return activity
}

const never: Activity = { games: 0, last: -1 }

/**
 * Who deserves a place most, first: rested longest, then played least, then
 * who ended the last match on the bench, then a coin that is the same on every
 * device.
 */
export function byTurn(played: readonly PlayedMatch[]): (a: PlayerId, b: PlayerId) => number {
  const activity = activityOf(played)
  const last = played.at(-1)
  const benched = new Set(
    last === undefined
      ? []
      : (['home', 'away'] as const).flatMap(
          (side) => sideNow(last.match, last.events, side)?.lineup.bench ?? [],
        ),
  )
  return function compare(a, b) {
    const first = activity.get(a) ?? never
    const second = activity.get(b) ?? never
    return (
      first.last - second.last ||
      first.games - second.games ||
      Number(benched.has(b)) - Number(benched.has(a)) ||
      stableHash(`${played.length}:${a}`) - stableHash(`${played.length}:${b}`)
    )
  }
}

/**
 * Who gives a place first under "quem jogou mais partidas": most games today,
 * then most matches in a row on the pitch, then a coin that is the same on
 * every device. The reverse of it is who plays on.
 */
export function byMostPlayed(played: readonly PlayedMatch[]): (a: PlayerId, b: PlayerId) => number {
  const activity = activityOf(played)
  const run = new Map<PlayerId, number>()
  const still = new Set<PlayerId>()
  ;[...played].reverse().forEach(({ match, events }, index) => {
    const { home, away } = participantsOf(match, events)
    const there = new Set([...home, ...away])
    if (index === 0) for (const id of there) still.add(id)
    for (const id of [...still]) {
      if (there.has(id)) run.set(id, index + 1)
      else still.delete(id)
    }
  })
  return function compare(a, b) {
    return (
      (activity.get(b)?.games ?? 0) - (activity.get(a)?.games ?? 0) ||
      (run.get(b) ?? 0) - (run.get(a) ?? 0) ||
      stableHash(`${a}:${played.length}:${a}`) - stableHash(`${b}:${played.length}:${b}`)
    )
  }
}

export type LineStanding =
  | { where: 'playing'; side: Side }
  /** In the next match, as it stands. */
  | { where: 'next'; side: Side }
  /** 1 is the first to come in. */
  | { where: 'outside'; turn: number }

export type DayLineRow = {
  playerId: PlayerId
  standing: LineStanding
  /** Finished matches today. */
  games: number
  /** Matches in a row not played, the one being played included; 0 when just played or playing. */
  outsideFor: number
  /** Their team on the board, when they have one. */
  teamId?: TeamId
  /** Playing, or next, for a team that is not theirs. */
  lentTo?: TeamId
}

/** The two sides of a match, as far as the line needs them. */
export type LineSides = { home: TeamSheet; away: TeamSheet }

export type DayLineInput = Omit<RotationInput, 'rules'> & {
  /** The match being played. */
  live?: PlayedMatch
  /** The next match, as it stands. */
  next?: LineSides
}

function liveSides(live: PlayedMatch | undefined): LineSides | undefined {
  if (!live) return undefined
  const home = sideNow(live.match, live.events, 'home')
  const away = sideNow(live.match, live.events, 'away')
  return home && away ? { home, away } : undefined
}

/** Whether anything of the day says who played: without it there is no line. */
function hasLineups(input: DayLineInput): boolean {
  return [...input.played, ...(input.live ? [input.live] : [])].some(({ match, events }) => {
    const { home, away } = participantsOf(match, events)
    return home.length + away.length > 0
  })
}

function sideIn(sides: LineSides | undefined, playerId: PlayerId): Side | undefined {
  if (!sides) return undefined
  if (squadOf(sides.home.lineup).includes(playerId)) return 'home'
  if (squadOf(sides.away.lineup).includes(playerId)) return 'away'
  return undefined
}

/**
 * Everyone of the day and where they stand: on the pitch, in the next match,
 * or outside in the order they come in. Those playing first, then those next,
 * then the line.
 */
export function dayLine(input: DayLineInput): DayLineRow[] {
  if (!hasLineups(input)) return []
  const { played, live, next, teams } = input
  const playing = liveSides(live)
  const sequence = live ? [...played, live] : played
  const activity = activityOf(sequence)
  const finished = activityOf(played)
  const compare = byTurn(sequence)

  const people = new Set<PlayerId>(input.players.map((player) => player.id))
  for (const sides of [playing, next]) {
    if (!sides) continue
    for (const id of [...squadOf(sides.home.lineup), ...squadOf(sides.away.lineup)]) people.add(id)
  }

  function teamOf(playerId: PlayerId): TeamId | undefined {
    return teams.find((team) => squadOf(team.lineup).includes(playerId))?.id
  }
  function lent(sides: LineSides, side: Side, playerId: PlayerId): TeamId | undefined {
    const wearing = sides[side].id
    const own = teams.filter((team) => squadOf(team.lineup).includes(playerId))
    const board = teams.find((team) => team.id === wearing)
    /* A team made of people with no team lends nobody; a reforco for the day is one already. */
    if (own.some((team) => team.id === wearing)) return undefined
    return board === undefined && own.length === 0 ? undefined : wearing
  }

  const rows: DayLineRow[] = []
  const outside: PlayerId[] = []
  for (const playerId of people) {
    const base = {
      playerId,
      games: finished.get(playerId)?.games ?? 0,
      outsideFor: sequence.length - 1 - (activity.get(playerId)?.last ?? -1),
    }
    const teamId = teamOf(playerId)
    const own = teamId === undefined ? {} : { teamId }
    const onPitch = sideIn(playing, playerId)
    const coming = sideIn(next, playerId)
    if (playing && onPitch) {
      const lentTo = lent(playing, onPitch, playerId)
      rows.push({
        ...base,
        ...own,
        standing: { where: 'playing', side: onPitch },
        ...(lentTo === undefined ? {} : { lentTo }),
      })
    } else if (next && coming) {
      const lentTo = lent(next, coming, playerId)
      rows.push({
        ...base,
        ...own,
        standing: { where: 'next', side: coming },
        ...(lentTo === undefined ? {} : { lentTo }),
      })
    } else {
      outside.push(playerId)
    }
  }
  const order: Record<LineStanding['where'], number> = { playing: 0, next: 1, outside: 2 }
  rows.sort(
    (a, b) =>
      order[a.standing.where] - order[b.standing.where] ||
      (a.standing.where !== 'outside' && b.standing.where !== 'outside'
        ? Number(a.standing.side === 'away') - Number(b.standing.side === 'away')
        : 0),
  )
  outside.sort(compare).forEach((playerId, index) => {
    const teamId = teamOf(playerId)
    rows.push({
      playerId,
      standing: { where: 'outside', turn: index + 1 },
      games: finished.get(playerId)?.games ?? 0,
      outsideFor: sequence.length - 1 - (activity.get(playerId)?.last ?? -1),
      ...(teamId === undefined ? {} : { teamId }),
    })
  })
  return rows
}

export type TeamLineRow = {
  team: TeamSheet
  /** Its own people who are here and not on the pitch. */
  free: PlayerId[]
  /** How many it plays with. */
  size: number
  /** Matches in a row it did not play, the one being played included. */
  outsideFor: number
  /** Finished matches it played today. */
  games: number
}

/**
 * The board's teams that are not on the pitch, longest rested first, with how
 * many of their own people are free ("Verde 4/6"). Between matches every team
 * is off the pitch.
 */
export function teamLine(input: DayLineInput): TeamLineRow[] {
  if (!hasLineups(input)) return []
  const { played, live, teams } = input
  const playing = liveSides(live)
  const sequence = live ? [...played, live] : played
  const here = new Set(input.players.map((player) => player.id))
  const busy = new Set(
    playing ? [...squadOf(playing.home.lineup), ...squadOf(playing.away.lineup)] : [],
  )
  function lastPlayed(teamId: TeamId): number {
    return sequence.reduce(
      (latest, { match }, index) =>
        match.homeTeamId === teamId || match.awayTeamId === teamId ? index : latest,
      -1,
    )
  }
  return teams
    .filter((team) => team.id !== playing?.home.id && team.id !== playing?.away.id)
    .map((team, order) => {
      const lending = new Set(reinforcementsOf(team))
      return {
        order,
        last: lastPlayed(team.id),
        row: {
          team,
          free: squadOf(team.lineup).filter(
            (id) => (here.has(id) || lending.has(id)) && !busy.has(id),
          ),
          size: team.lineup.slots.length,
          outsideFor: sequence.length - 1 - lastPlayed(team.id),
          games: played.filter(
            ({ match }) => match.homeTeamId === team.id || match.awayTeamId === team.id,
          ).length,
        },
      }
    })
    .sort((a, b) => a.last - b.last || a.order - b.order)
    .map(({ row }) => row)
}

/**
 * Wins in a row of a team up to the last match: what a win limit counts. A
 * draw breaks it; a shoot-out won does not (design/match-deciders.md, decision 4).
 */
export function streakOf(played: readonly PlayedMatch[], teamId: TeamId): number {
  let streak = 0
  for (const { match, events } of [...played].reverse()) {
    const side = match.homeTeamId === teamId ? 'home' : match.awayTeamId === teamId ? 'away' : null
    if (side === null || matchResultOf(match, events).winner !== side) break
    streak += 1
  }
  return streak
}

export type TeamStoryRow = {
  match: Match
  events: readonly MatchEvent[]
  /** The match's number in the day, from 1. */
  number: number
  side: Side
  sheet: SideSheet
  opponent: SideSheet | undefined
  score: Score
  /** Everyone who wore the shirt in this match. Empty: the match kept no lineup. */
  squad: PlayerId[]
  reinforcements: PlayerId[]
  /** Who was not in this team's match before, and who of that one is not in this. */
  joined: PlayerId[]
  left: PlayerId[]
  /** The same people as in the shirt's match before: nothing to say again. */
  same: boolean
}

/**
 * A team over the day: every match its shirt played, with who was in it, who
 * was a reforco and who changed since its match before. A projection of the
 * matches' own sides: there are no team versions. A match that kept no lineup
 * says nothing about who changed, and is skipped as "the match before".
 */
export function teamStory(played: readonly PlayedMatch[], teamId: TeamId): TeamStoryRow[] {
  const story: TeamStoryRow[] = []
  let before: PlayerId[] | undefined
  played.forEach(({ match, events }, index) => {
    const side = match.homeTeamId === teamId ? 'home' : match.awayTeamId === teamId ? 'away' : null
    if (side === null) return
    const sheet = sideStart(match, events, side)
    if (!sheet) return
    const squad = [...new Set([...squadOf(sheet.lineup), ...participantsOf(match, events)[side]])]
    const known = before !== undefined && squad.length > 0 ? before : undefined
    const joined = known ? squad.filter((id) => !known.includes(id)) : []
    const left = known ? known.filter((id) => !squad.includes(id)) : []
    story.push({
      match,
      events,
      number: index + 1,
      side,
      sheet,
      opponent: sideStart(match, events, side === 'home' ? 'away' : 'home'),
      score: scoreOf(match, events),
      squad,
      reinforcements: reinforcementsOf(sheet),
      joined,
      left,
      same: known !== undefined && joined.length === 0 && left.length === 0,
    })
    if (squad.length > 0) before = squad
  })
  return story
}

/** A shirt over the day: every side that wore one id, in match order. */
export type DayShirt = {
  teamId: TeamId
  /** The board team, while it exists. Absent: a side made for a match, or a team since deleted. */
  team?: TeamSheet
  /** The shirt as it is known now: the board team, else its last side. */
  sheet: TeamSheet
  /** One per match it played. Empty: a team of the board that has not played yet. */
  matches: TeamStoryRow[]
}

export type DayTeamsMatch = {
  match: Match
  events: readonly MatchEvent[]
  /** The match's number in the day, from 1. */
  number: number
  home: TeamStoryRow | undefined
  away: TeamStoryRow | undefined
}

export type DayTeams = {
  /** The matches given, oldest first, each with both sides as played. */
  matches: DayTeamsMatch[]
  /** Board teams in board order, then shirts that no longer have a column, by first match. */
  shirts: DayShirt[]
}

/**
 * Every team of the day, by match and by shirt (design/day-teams.md 1.2): a
 * projection of the matches' own sides, nothing stored. Who was outside during
 * a past match is not in it on purpose: presence has no times.
 */
export function dayTeams(played: readonly PlayedMatch[], teams: readonly TeamSheet[]): DayTeams {
  const worn: TeamId[] = []
  for (const { match } of played) {
    for (const id of [match.homeTeamId, match.awayTeamId]) if (!worn.includes(id)) worn.push(id)
  }
  const stories = new Map(worn.map((id) => [id, teamStory(played, id)]))
  function rowOf(teamId: TeamId, match: Match): TeamStoryRow | undefined {
    return stories.get(teamId)?.find((row) => row.match.id === match.id)
  }
  const onBoard = new Set(teams.map((team) => team.id))
  const shirts: DayShirt[] = teams.map((team) => ({
    teamId: team.id,
    team,
    sheet: team,
    matches: stories.get(team.id) ?? [],
  }))
  for (const teamId of worn) {
    if (onBoard.has(teamId)) continue
    const matches = stories.get(teamId) ?? []
    const sheet = matches.at(-1)?.sheet
    if (sheet) shirts.push({ teamId, sheet, matches })
  }
  return {
    matches: played.map(({ match, events }, index) => ({
      match,
      events,
      number: index + 1,
      home: rowOf(match.homeTeamId, match),
      away: rowOf(match.awayTeamId, match),
    })),
    shirts,
  }
}
