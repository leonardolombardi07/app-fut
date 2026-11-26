import { pollWinner, type Poll } from './community'
import { type MatchId, type PlayerId, type SessionId } from './ids'
import {
  creditedGoals,
  effectiveEvents,
  outcomeOf,
  participantsOf,
  scoreOf,
  sideStart,
  sides,
  tallyPlayers,
  type Match,
  type MatchEvent,
  type Side,
} from './match'
import { type Attendance, type Session, type SessionTally } from './session'
import { sessionsWithLineups, summarizeDay, type DayDetail } from './stats'

/*
 * A group's statistics over a period, from whatever was logged. Every level of
 * logging stays valid: a day may have only a total, and a match may have no
 * lineups. What a level cannot say is absent here, never zero.
 */

/** League points for a player's results, the usual 3, 1 and 0. */
export const resultPoints = { won: 3, drawn: 1, lost: 0 } as const

export type PlayResult = keyof typeof resultPoints

/** How many recent results a player's form shows. */
export const formLength = 5

/** What one player did over the period. */
export type PlayerStats = {
  playerId: PlayerId
  /** Days played: a match with them in it, or a goal in the day's total. */
  days: number
  /** Matches where a lineup puts them on the pitch. */
  games: number
  won: number
  drawn: number
  lost: number
  points: number
  /** Every goal credited to them, the day totals included. */
  goals: number
  /** Only the goals of `games`, so a rate per game compares like with like. */
  goalsInGames: number
  assists: number
  /** Goals their side scored and let in while they played. */
  goalsFor: number
  goalsAgainst: number
  /** Matches they started in goal, and how those went. */
  keeperGames: number
  cleanSheets: number
  conceded: number
  yellow: number
  red: number
  /** Best player of the day, by the group's poll. */
  crowns: number
  /** Best goal of the day, by the group's poll. */
  bestGoals: number
  /** The longest run of wins in a row, in the order the matches were played. */
  bestRun: number
  /** Wins in a row up to the last match played: alive while it lasts. */
  currentRun: number
  /** Matches with three goals or more. */
  hatTricks: number
  /** Their most goals in one day; the first such day stands until beaten. */
  bestDay: { sessionId: SessionId; goals: number } | undefined
  /** The last results, oldest first. */
  form: readonly PlayResult[]
  sessionIds: ReadonlySet<SessionId>
}

/** One day of the group. */
export type DayStats = {
  session: Session
  /** Matches with a result; `null` on a day logged without them. */
  matches: number | null
  /** `null` when nothing was written down about the day. */
  goals: number | null
  /**
   * Who was there, from the presence marks or, without them, the lineups.
   * `null` when neither says: a few scorers are not a head count.
   */
  players: number | null
  /** Minutes from matches the clock timed; `timedMatches` says how many. */
  minutes: number
  timedMatches: number
  detail: DayDetail
}

/** A match worth remembering, with its score. */
export type MatchMoment = {
  matchId: MatchId
  sessionId: SessionId
  match: Match
  home: number
  away: number
}

/** How many play together in a line-up the statistics follow: duplas, trios, quartetos. */
export const comboSizes = [2, 3, 4] as const
export type ComboSize = (typeof comboSizes)[number]

/**
 * A few players on the same side, in id order. Larger squads are skipped for
 * quartets: a squad of more than `maxComboSquad` is a whole roster logged as
 * one side, not people choosing to play together.
 */
export type ComboStats = {
  players: readonly PlayerId[]
  games: number
  won: number
  drawn: number
  lost: number
  points: number
}

export const maxComboSquad = 14

/** Two players on opposite sides: `won` is the first one's, `lost` the second's wins. */
export type RivalryStats = {
  players: readonly [PlayerId, PlayerId]
  games: number
  won: number
  drawn: number
  lost: number
}

/** Goals one player set up for another. */
export type AssistLink = { assistId: PlayerId; scorerId: PlayerId; goals: number }

export type GroupTotals = {
  days: number
  matches: number
  /** Per day the larger of the day's total and its matches, never both added. */
  goals: number
  /** Goals inside matches only: what a per-match average divides. */
  goalsInMatches: number
  assists: number
  yellow: number
  red: number
  draws: number
  /** Minutes the clock timed, and over how many matches. */
  minutes: number
  timedMatches: number
  /** Distinct people known to have played. */
  players: number
  /** Average people per day, over days where somebody counted. */
  averagePlayers: number | null
}

export type GroupRecords = {
  /** The widest margin. Equal ones: the first stands until beaten. */
  biggestWin: MatchMoment | undefined
  mostGoalsMatch: MatchMoment | undefined
  mostGoalsDay: { sessionId: SessionId; goals: number } | undefined
  /** Most goals by one player in one day. */
  bestDay: { playerId: PlayerId; sessionId: SessionId; goals: number } | undefined
  /** Most goals by one player in one match, two at least. */
  bestMatch: (MatchMoment & { playerId: PlayerId; goals: number }) | undefined
  /**
   * The largest deficit a winner came back from, by the order the goals were
   * logged in. `winner` trailed by `deficit` at some point.
   */
  biggestComeback: (MatchMoment & { winner: Side; deficit: number }) | undefined
  /** Most wins in a row by one team in one day, two at least: who stayed on longest. */
  longestStay: { sessionId: SessionId; team: string; wins: number } | undefined
}

export type GroupStats = {
  totals: GroupTotals
  /** Oldest first. */
  days: readonly DayStats[]
  players: ReadonlyMap<PlayerId, PlayerStats>
  combos: Readonly<Record<ComboSize, readonly ComboStats[]>>
  rivalries: readonly RivalryStats[]
  assistLinks: readonly AssistLink[]
  records: GroupRecords
}

export type GroupStatsInput = {
  /** The days to read; only finished ones count. */
  sessions: readonly Session[]
  /** Matches of any session; those of other days and unfinished ones are skipped. */
  matches: readonly Match[]
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>
  /** The tally that stands for each session. */
  tallies: ReadonlyMap<SessionId, SessionTally>
  attendances: readonly Attendance[]
  polls: readonly Poll[]
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] }

type PlayerBuilder = Omit<Mutable<PlayerStats>, 'sessionIds'> & {
  sessionIds: Set<SessionId>
  results: PlayResult[]
}

function emptyPlayer(playerId: PlayerId): PlayerBuilder {
  return {
    playerId,
    days: 0,
    games: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    points: 0,
    goals: 0,
    goalsInGames: 0,
    assists: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    keeperGames: 0,
    cleanSheets: 0,
    conceded: 0,
    yellow: 0,
    red: 0,
    crowns: 0,
    bestGoals: 0,
    bestRun: 0,
    currentRun: 0,
    hatTricks: 0,
    bestDay: undefined,
    form: [],
    sessionIds: new Set(),
    results: [],
  }
}

/** Minutes between kick-off and the end, when the clock saw both. */
export function timedMinutes(match: Pick<Match, 'startedAt' | 'endedAt'>): number | undefined {
  if (match.startedAt === undefined || match.endedAt === undefined) return undefined
  const minutes = Math.round((Date.parse(match.endedAt) - Date.parse(match.startedAt)) / 60_000)
  return Number.isFinite(minutes) && minutes > 0 ? minutes : undefined
}

/** Every subset of `size` from ids already in order, in order. */
function subsets(ids: readonly PlayerId[], size: number): PlayerId[][] {
  const out: PlayerId[][] = []
  const pick: PlayerId[] = []
  function walk(from: number): void {
    if (pick.length === size) {
      out.push([...pick])
      return
    }
    for (let index = from; index <= ids.length - (size - pick.length); index++) {
      const id = ids[index]
      if (id === undefined) continue
      pick.push(id)
      walk(index + 1)
      pick.pop()
    }
  }
  walk(0)
  return out
}

/** Everything the statistics screen reads, in one pass over the period's logs. */
export function groupStats(input: GroupStatsInput): GroupStats {
  const sessions = input.sessions
    .filter((session) => session.status === 'finished')
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id))
  const sessionIds = new Set(sessions.map((session) => session.id))
  const startsAt = new Map(sessions.map((session) => [session.id, session.startsAt]))
  const matchesOf = new Map<SessionId, Match[]>()
  for (const match of input.matches) {
    if (match.status !== 'finished' || match.context.kind !== 'session') continue
    if (!sessionIds.has(match.context.sessionId)) continue
    const list = matchesOf.get(match.context.sessionId)
    if (list) list.push(match)
    else matchesOf.set(match.context.sessionId, [match])
  }
  /* Played order: by day, then kick-off, else the end, else the id. */
  const ordered = [...matchesOf.values()].flat().sort((a, b) => {
    const day = (a.context.kind === 'session' ? startsAt.get(a.context.sessionId) : '') ?? ''
    const other = (b.context.kind === 'session' ? startsAt.get(b.context.sessionId) : '') ?? ''
    return (
      day.localeCompare(other) ||
      (a.startedAt ?? a.endedAt ?? '').localeCompare(b.startedAt ?? b.endedAt ?? '') ||
      a.id.localeCompare(b.id)
    )
  })

  const players = new Map<PlayerId, PlayerBuilder>()
  function playerOf(playerId: PlayerId): PlayerBuilder {
    let row = players.get(playerId)
    if (!row) {
      row = emptyPlayer(playerId)
      players.set(playerId, row)
    }
    return row
  }
  const combos = new Map<ComboSize, Map<string, Mutable<ComboStats>>>(
    comboSizes.map((size) => [size, new Map()]),
  )
  const rivalries = new Map<string, Mutable<RivalryStats>>()
  const links = new Map<string, AssistLink & { goals: number }>()
  const peopleOf = new Map<SessionId, Set<PlayerId>>()
  function peopleAt(sessionId: SessionId): Set<PlayerId> {
    let people = peopleOf.get(sessionId)
    if (!people) {
      people = new Set()
      peopleOf.set(sessionId, people)
    }
    return people
  }
  const records: Mutable<GroupRecords> = {
    biggestWin: undefined,
    mostGoalsMatch: undefined,
    mostGoalsDay: undefined,
    bestDay: undefined,
    bestMatch: undefined,
    biggestComeback: undefined,
    longestStay: undefined,
  }
  /** Wins in a row of each team of each day, while it lasts. */
  const stays = new Map<string, number>()
  let assists = 0
  let yellow = 0
  let red = 0
  let draws = 0

  for (const match of ordered) {
    if (match.context.kind !== 'session') continue
    const { sessionId } = match.context
    const events = input.eventsByMatch.get(match.id) ?? []
    const score = scoreOf(match, events)
    const outcome = outcomeOf(score)
    if (outcome === 'draw') draws += 1
    const moment: MatchMoment = { matchId: match.id, sessionId, match, ...score }
    const margin = Math.abs(score.home - score.away)
    const best = records.biggestWin
    if (margin > 0 && (!best || margin > Math.abs(best.home - best.away))) {
      records.biggestWin = moment
    }
    const most = records.mostGoalsMatch
    if (score.home + score.away > 0 && (!most || score.home + score.away > most.home + most.away)) {
      records.mostGoalsMatch = moment
    }

    if (outcome !== 'draw') {
      /* How far behind the winner ever was, goal by goal. */
      let ahead = 0
      let deficit = 0
      for (const event of effectiveEvents(events)) {
        if (event.type !== 'goal') continue
        const scoring: Side | undefined =
          event.teamId === match.homeTeamId
            ? 'home'
            : event.teamId === match.awayTeamId
              ? 'away'
              : undefined
        if (scoring === undefined) continue
        ahead += scoring === outcome ? 1 : -1
        deficit = Math.max(deficit, -ahead)
      }
      if (deficit > (records.biggestComeback?.deficit ?? 0)) {
        records.biggestComeback = { ...moment, winner: outcome, deficit }
      }
    }
    for (const side of sides) {
      const teamId = side === 'home' ? match.homeTeamId : match.awayTeamId
      const key = `${sessionId}|${teamId}`
      const wins = outcome === side ? (stays.get(key) ?? 0) + 1 : 0
      stays.set(key, wins)
      if (wins >= 2 && wins > (records.longestStay?.wins ?? 0)) {
        records.longestStay = { sessionId, team: match.context.sides[side].name, wins }
      }
    }

    const played = participantsOf(match, events)
    const people = peopleAt(sessionId)
    for (const side of sides) {
      const other: Side = side === 'home' ? 'away' : 'home'
      const result: PlayResult = outcome === 'draw' ? 'drawn' : outcome === side ? 'won' : 'lost'
      const squad = [...new Set(played[side])]
      const keeperId = sideStart(match, events, side)?.lineup.slots[0] ?? null
      for (const playerId of squad) {
        people.add(playerId)
        const row = playerOf(playerId)
        row.games += 1
        row[result] += 1
        row.points += resultPoints[result]
        row.goalsFor += score[side]
        row.goalsAgainst += score[other]
        row.results.push(result)
        row.sessionIds.add(sessionId)
        if (playerId === keeperId) {
          row.keeperGames += 1
          row.conceded += score[other]
          if (score[other] === 0) row.cleanSheets += 1
        }
      }
      const sorted = [...squad].sort()
      for (const size of comboSizes) {
        if (size > 2 && sorted.length > maxComboSquad) continue
        const bySize = combos.get(size)
        if (!bySize) continue
        for (const members of subsets(sorted, size)) {
          const key = members.join('|')
          let combo = bySize.get(key)
          if (!combo) {
            combo = { players: members, games: 0, won: 0, drawn: 0, lost: 0, points: 0 }
            bySize.set(key, combo)
          }
          combo.games += 1
          combo[result] += 1
          combo.points += resultPoints[result]
        }
      }
    }
    /* Head to head: each home player against each away player, from the first id's side. */
    for (const home of new Set(played.home)) {
      for (const away of new Set(played.away)) {
        if (home === away) continue
        const [first, second] = home < away ? [home, away] : [away, home]
        const key = `${first}|${second}`
        let rivalry = rivalries.get(key)
        if (!rivalry) {
          rivalry = { players: [first, second], games: 0, won: 0, drawn: 0, lost: 0 }
          rivalries.set(key, rivalry)
        }
        rivalry.games += 1
        const firstSide: Side = first === home ? 'home' : 'away'
        if (outcome === 'draw') rivalry.drawn += 1
        else if (outcome === firstSide) rivalry.won += 1
        else rivalry.lost += 1
      }
    }
    for (const goal of creditedGoals(events)) {
      if (goal.scorerId === undefined || goal.assistId === undefined) continue
      const key = `${goal.assistId}|${goal.scorerId}`
      const link = links.get(key)
      if (link) link.goals += 1
      else links.set(key, { assistId: goal.assistId, scorerId: goal.scorerId, goals: 1 })
    }
    const inGame = new Set([...played.home, ...played.away])
    for (const [playerId, tally] of tallyPlayers(events)) {
      const row = playerOf(playerId)
      row.sessionIds.add(sessionId)
      row.assists += tally.assists
      row.yellow += tally.yellow
      row.red += tally.red
      if (inGame.has(playerId)) row.goalsInGames += tally.goals
      if (tally.goals >= 3) row.hatTricks += 1
      if (tally.goals >= 2 && tally.goals > (records.bestMatch?.goals ?? 0)) {
        records.bestMatch = { ...moment, playerId, goals: tally.goals }
      }
      assists += tally.assists
      yellow += tally.yellow
      red += tally.red
    }
  }

  const withLineups = sessionsWithLineups(ordered, input.eventsByMatch)
  const days: DayStats[] = []
  let goals = 0
  let goalsInMatches = 0
  let minutes = 0
  let timedMatches = 0
  let matchCount = 0
  for (const session of sessions) {
    const dayMatches = matchesOf.get(session.id) ?? []
    const tally = input.tallies.get(session.id)
    const summary = summarizeDay(dayMatches, input.eventsByMatch, tally)
    const onPitch = peopleAt(session.id)
    /*
     * Once the presence pass is done, an "in" not marked absent was there, as
     * the show-up history reads it. Being there is a day played.
     */
    const answers = input.attendances.filter((row) => row.sessionId === session.id)
    const passDone = answers.some((row) => row.present !== null)
    const present = passDone
      ? answers.flatMap((row) =>
          row.answer === 'in' && row.present !== false ? [row.playerId] : [],
        )
      : []
    for (const playerId of present) playerOf(playerId).sessionIds.add(session.id)
    const people = passDone
      ? new Set([...present, ...onPitch])
      : withLineups.has(session.id)
        ? onPitch
        : undefined
    /* The day's goals per player: the larger of its matches and its total. */
    for (const scorer of summary.scorers) {
      const row = playerOf(scorer.playerId)
      row.goals += scorer.goals
      row.sessionIds.add(session.id)
      if (scorer.goals > (row.bestDay?.goals ?? 0)) {
        row.bestDay = { sessionId: session.id, goals: scorer.goals }
      }
      const top = records.bestDay
      if (!top || scorer.goals > top.goals) {
        records.bestDay = { playerId: scorer.playerId, sessionId: session.id, goals: scorer.goals }
      }
    }
    let dayMinutes = 0
    let dayTimed = 0
    for (const match of dayMatches) {
      const length = timedMinutes(match)
      if (length === undefined) continue
      dayMinutes += length
      dayTimed += 1
    }
    days.push({
      session,
      matches: summary.matches > 0 ? summary.matches : null,
      goals: summary.detail === 'none' ? null : summary.goals,
      players: people === undefined || people.size === 0 ? null : people.size,
      minutes: dayMinutes,
      timedMatches: dayTimed,
      detail: summary.detail,
    })
    goals += summary.goals
    goalsInMatches += summary.goalsInMatches
    minutes += dayMinutes
    timedMatches += dayTimed
    matchCount += summary.matches
    const topDay = records.mostGoalsDay
    if (summary.goals > 0 && (!topDay || summary.goals > topDay.goals)) {
      records.mostGoalsDay = { sessionId: session.id, goals: summary.goals }
    }
  }

  for (const poll of input.polls) {
    if (!sessionIds.has(poll.sessionId)) continue
    const winner = pollWinner(poll)
    if (winner === null) continue
    const row = playerOf(winner)
    if (poll.kind === 'bestPlayer') row.crowns += 1
    else row.bestGoals += 1
  }

  const result = new Map<PlayerId, PlayerStats>()
  for (const [playerId, { results, ...row }] of players) {
    let run = 0
    for (const outcome of results) {
      run = outcome === 'won' ? run + 1 : 0
      row.bestRun = Math.max(row.bestRun, run)
    }
    row.currentRun = run
    result.set(playerId, {
      ...row,
      days: row.sessionIds.size,
      form: results.slice(-formLength),
    })
  }

  const counted = days.flatMap((day) => (day.players === null ? [] : [day.players]))
  return {
    totals: {
      days: days.length,
      matches: matchCount,
      goals,
      goalsInMatches,
      assists,
      yellow,
      red,
      draws,
      minutes,
      timedMatches,
      players: result.size,
      averagePlayers:
        counted.length === 0
          ? null
          : counted.reduce((sum, count) => sum + count, 0) / counted.length,
    },
    days,
    players: result,
    combos: {
      2: [...(combos.get(2)?.values() ?? [])],
      3: [...(combos.get(3)?.values() ?? [])],
      4: [...(combos.get(4)?.values() ?? [])],
    },
    rivalries: [...rivalries.values()],
    assistLinks: [...links.values()],
    records,
  }
}

/** A count per game, or `null` with no game: a dash, never zero. */
export function perGame(count: number, games: number): number | null {
  return games === 0 ? null : count / games
}

/** Wins as a percentage of games, or `null` with no game. */
export function winRate(row: Pick<PlayerStats, 'won' | 'games'>): number | null {
  return row.games === 0 ? null : (row.won / row.games) * 100
}

/**
 * Aproveitamento: points won over points possible, as a percentage, or `null`
 * with no game. Not the same as the share of games won.
 */
export function pointsRate(row: Pick<PlayerStats, 'points' | 'games'>): number | null {
  return row.games === 0 ? null : (row.points / (row.games * resultPoints.won)) * 100
}

/**
 * Places for values already in ranking order: equal values share a place and
 * the next one skips (1, 1, 3), as in a table.
 */
export function sharedPlaces(values: readonly number[]): number[] {
  const places: number[] = []
  values.forEach((value, index) => {
    const previous = places[index - 1]
    places.push(
      index > 0 && previous !== undefined && values[index - 1] === value ? previous : index + 1,
    )
  })
  return places
}

/**
 * The fewest games that make a rate count: a quarter of what the most regular
 * player played, at least one. One game won must not top the win rate.
 */
export function suggestedMinGames(mostGames: number): number {
  return Math.max(1, Math.ceil(mostGames / 4))
}

/**
 * Everyone who shares the best row by `compare` (negative: `a` is better).
 * A highlight never picks one of several equals by an arbitrary order.
 */
export function leaders<T>(rows: Iterable<T>, compare: (a: T, b: T) => number): T[] {
  let best: T[] = []
  for (const row of rows) {
    const first = best[0]
    if (first === undefined) {
      best = [row]
      continue
    }
    const order = compare(row, first)
    if (order < 0) best = [row]
    else if (order === 0) best.push(row)
  }
  return best
}

/** Aproveitamento of any record with points and games. */
export function recordRate(row: { points: number; games: number }): number {
  return row.games === 0 ? 0 : (row.points / (row.games * resultPoints.won)) * 100
}
