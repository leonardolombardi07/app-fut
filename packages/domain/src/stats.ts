import { type MatchId, type PlayerId, type SessionId, type TeamId } from './ids'
import { kickTallies, matchResultOf, statOutcomeOf } from './decider'
import {
  creditedGoals,
  effectiveEvents,
  participantsOf,
  protagonistOf,
  scoreOf,
  scoringEvents,
  sideStart,
  tallyPlayers,
  timedMinutes,
  type Match,
  type MatchEvent,
  type MatchSide,
} from './match'
import { squadOf } from './lineup'
import { type AccountFacts } from './person'
import { type Attendance, type SessionTally } from './session'
import { reliabilityOf, type TrustProfile } from './trust'
import { type ScorerRow, type Tiebreaker } from './competition'
import { tableOf, type TableRow } from './championship'

/** What one player did across a set of matches. */
export type PlayerRecord = {
  playerId: PlayerId
  games: number
  won: number
  drawn: number
  lost: number
  goals: number
  assists: number
  /** Distinct sessions with a match played or a goal in the day's tally. */
  sessions: number
  /** Which sessions those are: what a calendar of the player's days reads. */
  sessionIds: ReadonlySet<SessionId>
}

function emptyRecord(playerId: PlayerId): PlayerRecord {
  return {
    playerId,
    games: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    goals: 0,
    assists: 0,
    sessions: 0,
    sessionIds: new Set(),
  }
}

/**
 * Results and stats per player from finished matches and from the tallies of
 * days logged without them. A tally counts only what the matches of that day
 * do not already show. Events without a scorer still count for the result.
 */
export function computeRecords(
  matches: readonly Match[],
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>,
  options: {
    /** The tally that stands for each session. */
    tallies?: ReadonlyMap<SessionId, SessionTally>
    /** Who is in each competition team; session matches carry their own lineups. */
    rosters?: ReadonlyMap<TeamId, readonly PlayerId[]>
  } = {},
): Map<PlayerId, PlayerRecord> {
  const goalsInSession = new Map<SessionId, Map<PlayerId, number>>()
  const records = new Map<PlayerId, PlayerRecord>()
  const sessionsOf = new Map<PlayerId, Set<SessionId>>()
  function recordOf(playerId: PlayerId): PlayerRecord {
    let record = records.get(playerId)
    if (!record) {
      record = emptyRecord(playerId)
      records.set(playerId, record)
    }
    return record
  }

  for (const match of matches) {
    if (match.status !== 'finished') continue
    const events = eventsByMatch.get(match.id) ?? []
    const outcome = statOutcomeOf(match, events)
    const played = participantsOf(match, events, options.rosters)
    const results = [
      { players: played.home, won: outcome === 'home' },
      { players: played.away, won: outcome === 'away' },
    ]
    for (const side of results) {
      for (const playerId of new Set(side.players)) {
        const record = recordOf(playerId)
        record.games += 1
        if (outcome === 'draw') record.drawn += 1
        else if (side.won) record.won += 1
        else record.lost += 1
        if (match.context.kind === 'session') {
          let sessions = sessionsOf.get(playerId)
          if (!sessions) {
            sessions = new Set()
            sessionsOf.set(playerId, sessions)
          }
          sessions.add(match.context.sessionId)
        }
      }
    }
    for (const [playerId, tally] of tallyPlayers(events)) {
      const record = recordOf(playerId)
      record.goals += tally.goals
      record.assists += tally.assists
      if (match.context.kind === 'session' && tally.goals > 0) {
        let scored = goalsInSession.get(match.context.sessionId)
        if (!scored) {
          scored = new Map()
          goalsInSession.set(match.context.sessionId, scored)
        }
        scored.set(playerId, (scored.get(playerId) ?? 0) + tally.goals)
      }
    }
  }
  for (const [sessionId, tally] of options.tallies ?? []) {
    for (const { playerId, goals } of tally.scorers) {
      recordOf(playerId).goals += Math.max(
        0,
        goals - (goalsInSession.get(sessionId)?.get(playerId) ?? 0),
      )
      let seen = sessionsOf.get(playerId)
      if (!seen) {
        seen = new Set()
        sessionsOf.set(playerId, seen)
      }
      seen.add(sessionId)
    }
  }
  for (const [playerId, sessions] of sessionsOf) {
    const record = recordOf(playerId)
    record.sessions = sessions.size
    record.sessionIds = sessions
  }
  return records
}

/**
 * Days whose matches say who played: every finished match of the day has a
 * lineup on both sides. On any other day only the scorers are known, so not
 * appearing is no evidence of not playing.
 */
export function sessionsWithLineups(
  matches: readonly Match[],
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>,
): Set<SessionId> {
  const complete = new Map<SessionId, boolean>()
  for (const match of matches) {
    if (match.status !== 'finished' || match.context.kind !== 'session') continue
    const played = participantsOf(match, eventsByMatch.get(match.id) ?? [])
    const known = played.home.length > 0 && played.away.length > 0
    const { sessionId } = match.context
    complete.set(sessionId, (complete.get(sessionId) ?? true) && known)
  }
  return new Set([...complete].flatMap(([sessionId, known]) => (known ? [sessionId] : [])))
}

/**
 * How much a day was logged. It is never a mode anyone picks: it is read off
 * the data, and any day can move up later.
 */
export type DayDetail = 'none' | 'total' | 'scorers' | 'matches' | 'full'

export type DaySummary = {
  matches: number
  goals: number
  /** What the matches alone say: a tally cannot go below it. */
  goalsInMatches: number
  scorersInMatches: ReadonlyMap<PlayerId, number>
  scorers: ScorerRow[]
  detail: DayDetail
}

/** One session day, from whatever was recorded about it. */
export function summarizeDay(
  matches: readonly Match[],
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>,
  tally: SessionTally | undefined,
): DaySummary {
  const counted = matches.filter((match) => match.status === 'live' || match.status === 'finished')
  const events = counted.flatMap((match) => eventsByMatch.get(match.id) ?? [])
  /* Own goals are goals of the day too, credited to nobody. */
  const goals = scoringEvents(events)
  const inMatches = new Map<PlayerId, number>()
  const rows = new Map<PlayerId, ScorerRow>()
  for (const [playerId, stats] of tallyPlayers(events)) {
    if (stats.goals > 0) inMatches.set(playerId, stats.goals)
    rows.set(playerId, { playerId, goals: stats.goals, assists: stats.assists })
  }
  for (const { playerId, goals: told } of tally?.scorers ?? []) {
    const row = rows.get(playerId)
    rows.set(playerId, {
      playerId,
      goals: Math.max(told, row?.goals ?? 0),
      assists: row?.assists ?? 0,
    })
  }
  const scorers = [...rows.values()]
    .filter((row) => row.goals > 0)
    .sort(
      (a, b) => b.goals - a.goals || b.assists - a.assists || a.playerId.localeCompare(b.playerId),
    )
  const named = scorers.reduce((sum, row) => sum + row.goals, 0)
  const full = counted.every((match) => {
    const log = eventsByMatch.get(match.id) ?? []
    const played = participantsOf(match, log)
    return (
      played.home.length > 0 &&
      played.away.length > 0 &&
      creditedGoals(log).every(
        (goal) => goal.scorerId !== undefined && goal.minute !== undefined,
      ) &&
      scoringEvents(log).every((goal) => goal.minute !== undefined)
    )
  })
  return {
    matches: counted.length,
    goals: Math.max(goals.length, tally?.totalGoals ?? 0, named),
    goalsInMatches: goals.length,
    scorersInMatches: inMatches,
    scorers,
    detail:
      counted.length > 0
        ? full && (tally?.totalGoals ?? 0) <= goals.length
          ? 'full'
          : 'matches'
        : !tally
          ? 'none'
          : named > 0
            ? 'scorers'
            : 'total',
  }
}

/** What one player did on one day. */
export type DayPlayerRow = {
  playerId: PlayerId
  /** The larger of the tally and the matches, never their sum. */
  goals: number
  assists: number
  yellow: number
  red: number
  /** Finished matches only, and only meaningful when `DayLeaders.lineupsKnown`. */
  games: number
  won: number
  drawn: number
  /** The whole length of each timed match they played (architecture.md section 18). */
  minutes: number
  /** Goals from the spot. */
  penalties: number
  penaltiesMissed: number
  ownGoals: number
  saves: number
  woodwork: number
  /** Shoot-out kicks: never goals (architecture.md section 11, "A level game: extra time, shoot-outs, golden goal"). */
  kicksScored: number
  kicksMissed: number
  /** Shoot-out kicks saved in goal. */
  kickSaves: number
}

/**
 * The day per player, for a card that ranks it by any stat. Kept apart from
 * `summarizeDay` because lists of sessions summarize every row and do not need it.
 */
export type DayLeaders = {
  rows: readonly DayPlayerRow[]
  assists: number
  cards: number
  /**
   * Every finished match has both lineups, so games and wins are true. With one
   * score-only match a ranking by wins would be wrong, not merely incomplete.
   */
  lineupsKnown: boolean
}

/** A stat the day can be ranked by. */
export type DayStat =
  | 'goals'
  | 'assists'
  | 'wins'
  | 'cards'
  | 'minutes'
  | 'goalsPerGame'
  | 'games'
  | 'draws'
  | 'yellow'
  | 'red'
  | 'penalties'
  | 'penaltiesMissed'
  | 'ownGoals'
  | 'saves'
  | 'woodwork'
  | 'kicksScored'
  | 'kicksMissed'
  | 'kickSaves'

function emptyDayRow(playerId: PlayerId): DayPlayerRow {
  return {
    playerId,
    goals: 0,
    assists: 0,
    yellow: 0,
    red: 0,
    games: 0,
    won: 0,
    drawn: 0,
    minutes: 0,
    penalties: 0,
    penaltiesMissed: 0,
    ownGoals: 0,
    saves: 0,
    woodwork: 0,
    kicksScored: 0,
    kicksMissed: 0,
    kickSaves: 0,
  }
}

/** One session day per player, from whatever was recorded about it. */
export function dayLeaders(
  matches: readonly Match[],
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>,
  tally: SessionTally | undefined,
): DayLeaders {
  const rows = new Map<PlayerId, DayPlayerRow>()
  function rowOf(playerId: PlayerId): DayPlayerRow {
    let row = rows.get(playerId)
    if (!row) {
      row = emptyDayRow(playerId)
      rows.set(playerId, row)
    }
    return row
  }
  const counted = matches.filter((match) => match.status === 'live' || match.status === 'finished')
  const events = counted.flatMap((match) => eventsByMatch.get(match.id) ?? [])
  for (const [playerId, stats] of tallyPlayers(events)) {
    const row = rowOf(playerId)
    row.goals = stats.goals
    row.assists = stats.assists
    row.yellow = stats.cards.yellow
    row.red = stats.cards.red
    row.ownGoals = stats.ownGoals
  }
  for (const match of counted) {
    for (const goal of creditedGoals(eventsByMatch.get(match.id) ?? [])) {
      if (goal.penalty === true && goal.scorerId !== undefined) rowOf(goal.scorerId).penalties += 1
    }
  }
  for (const event of effectiveEvents(events)) {
    if (event.type !== 'moment') continue
    const who = protagonistOf(event)
    if (who === undefined) continue
    if (event.kind === 'save') rowOf(who).saves += 1
    else if (event.kind === 'woodwork') rowOf(who).woodwork += 1
    else if (event.kind === 'penaltyMissed') rowOf(who).penaltiesMissed += 1
  }
  for (const [playerId, kicks] of kickTallies(counted, eventsByMatch)) {
    const row = rowOf(playerId)
    row.kicksScored = kicks.scored
    row.kicksMissed = kicks.missed
    row.kickSaves = kicks.saves
  }
  for (const { playerId, goals } of tally?.scorers ?? []) {
    const row = rowOf(playerId)
    row.goals = Math.max(row.goals, goals)
  }
  /* A live score is not a result yet: games, wins and minutes read finished matches only. */
  const finished = counted.filter((match) => match.status === 'finished')
  let lineupsKnown = finished.length > 0
  for (const match of finished) {
    const log = eventsByMatch.get(match.id) ?? []
    const played = participantsOf(match, log)
    if (played.home.length === 0 || played.away.length === 0) lineupsKnown = false
    const outcome = statOutcomeOf(match, log)
    const length = timedMinutes(match) ?? 0
    const home = new Set(played.home)
    const away = new Set(played.away)
    /* Someone who changed sides played one game, and won it only if they never played for the loser. */
    for (const playerId of new Set([...home, ...away])) {
      const row = rowOf(playerId)
      row.games += 1
      row.minutes += length
      if (outcome === 'draw') row.drawn += 1
      else if (outcome === 'home' ? !away.has(playerId) : !home.has(playerId)) row.won += 1
    }
  }
  const all = [...rows.values()]
  return {
    rows: all,
    assists: all.reduce((sum, row) => sum + row.assists, 0),
    cards: all.reduce((sum, row) => sum + row.yellow + row.red, 0),
    lineupsKnown,
  }
}

/**
 * The rest of a day's numbers, beside the headline ones. Each is `undefined`
 * or 0 when the log cannot back it, so a card shows only what was recorded.
 * Apart from `summarizeDay` for the same reason as `DayLeaders`.
 */
export type DayNumbers = {
  /** Played minutes of the matches the clock saw start and end, and how many those are. */
  minutes: { total: number; matches: number } | undefined
  /** Goals per match, from the matches alone. */
  goalsPerMatch: number | undefined
  /** Who played, only when every match has both lineups. */
  players: number | undefined
  /** Different players who scored. */
  scorers: number
  /** Finished matches only: a live score is not a draw yet. */
  draws: number
  /** The widest margin of a finished match, from the winner's side. */
  biggestWin:
    { matchId: MatchId; winner: TeamId; goalsFor: number; goalsAgainst: number } | undefined
  yellow: number
  red: number
  ownGoals: number
  penalties: number
  saves: number
  woodwork: number
  penaltiesMissed: number
  /** Finished matches settled by a shoot-out after a level score. */
  shootouts: number
}

/** The rest of one session day's numbers, from its matches. */
export function dayNumbers(
  matches: readonly Match[],
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>,
  scorers: number,
): DayNumbers {
  const counted = matches.filter((match) => match.status === 'live' || match.status === 'finished')
  const numbers: DayNumbers = {
    minutes: undefined,
    goalsPerMatch: undefined,
    players: undefined,
    scorers,
    draws: 0,
    biggestWin: undefined,
    yellow: 0,
    red: 0,
    ownGoals: 0,
    penalties: 0,
    saves: 0,
    woodwork: 0,
    penaltiesMissed: 0,
    shootouts: 0,
  }
  let goals = 0
  let minutes = 0
  let timed = 0
  const players = new Set<PlayerId>()
  let lineupsKnown = counted.length > 0
  for (const match of counted) {
    const events = eventsByMatch.get(match.id) ?? []
    goals += scoringEvents(events).length
    const length = match.status === 'finished' ? timedMinutes(match) : undefined
    if (length !== undefined) {
      minutes += length
      timed += 1
    }
    const played = participantsOf(match, events)
    if (played.home.length === 0 || played.away.length === 0) lineupsKnown = false
    for (const playerId of [...played.home, ...played.away]) players.add(playerId)
    for (const event of effectiveEvents(events)) {
      if (event.type === 'card' && event.card === 'yellow') numbers.yellow += 1
      else if (event.type === 'card' && event.card === 'red') numbers.red += 1
      else if (event.type === 'ownGoal') numbers.ownGoals += 1
      else if (event.type === 'goal' && event.penalty === true) numbers.penalties += 1
      else if (event.type === 'moment' && event.kind === 'save') numbers.saves += 1
      else if (event.type === 'moment' && event.kind === 'woodwork') numbers.woodwork += 1
      else if (event.type === 'moment' && event.kind === 'penaltyMissed') {
        numbers.penaltiesMissed += 1
      }
    }
    if (match.status !== 'finished') continue
    const score = scoreOf(match, events)
    const outcome = statOutcomeOf(match, events)
    if (matchResultOf(match, events).decider?.kind === 'shootout') numbers.shootouts += 1
    if (outcome === 'draw') {
      numbers.draws += 1
      continue
    }
    const won = outcome === 'home'
    const win = {
      matchId: match.id,
      winner: won ? match.homeTeamId : match.awayTeamId,
      goalsFor: won ? score.home : score.away,
      goalsAgainst: won ? score.away : score.home,
    }
    const best = numbers.biggestWin
    /* The widest margin; between equal margins, the one with more goals, then the first. */
    if (
      !best ||
      win.goalsFor - win.goalsAgainst > best.goalsFor - best.goalsAgainst ||
      (win.goalsFor - win.goalsAgainst === best.goalsFor - best.goalsAgainst &&
        win.goalsFor > best.goalsFor)
    ) {
      numbers.biggestWin = win
    }
  }
  if (timed > 0) numbers.minutes = { total: minutes, matches: timed }
  if (counted.length > 0) numbers.goalsPerMatch = goals / counted.length
  if (lineupsKnown) numbers.players = players.size
  return numbers
}

/** The stats a day can honestly be ranked by: those with something to show. */
export function dayStats(leaders: DayLeaders, goals: number): DayStat[] {
  const { rows, lineupsKnown } = leaders
  function any(value: (row: DayPlayerRow) => number): boolean {
    return rows.some((row) => value(row) > 0)
  }
  const stats: DayStat[] = []
  if (goals > 0) stats.push('goals')
  if (leaders.assists > 0) stats.push('assists')
  if (lineupsKnown) stats.push('wins')
  if (leaders.cards > 0) stats.push('cards')
  if (any((row) => row.minutes)) stats.push('minutes')
  if (lineupsKnown && any((row) => row.goals)) stats.push('goalsPerGame')
  if (lineupsKnown) stats.push('games')
  if (lineupsKnown && any((row) => row.drawn)) stats.push('draws')
  if (any((row) => row.yellow)) stats.push('yellow')
  if (any((row) => row.red)) stats.push('red')
  if (any((row) => row.penalties)) stats.push('penalties')
  if (any((row) => row.penaltiesMissed)) stats.push('penaltiesMissed')
  if (any((row) => row.ownGoals)) stats.push('ownGoals')
  if (any((row) => row.saves)) stats.push('saves')
  if (any((row) => row.woodwork)) stats.push('woodwork')
  if (any((row) => row.kicksScored)) stats.push('kicksScored')
  if (any((row) => row.kicksMissed)) stats.push('kicksMissed')
  if (any((row) => row.kickSaves)) stats.push('kickSaves')
  return stats
}

/** A player's goals per finished game they played, or 0 without a game. */
export function goalsPerGame(row: DayPlayerRow): number {
  return row.games === 0 ? 0 : row.goals / row.games
}

function statValue(row: DayPlayerRow, stat: DayStat): number {
  switch (stat) {
    case 'goals':
      return row.goals
    case 'assists':
      return row.assists
    case 'wins':
      return row.won
    case 'cards':
      return row.red * 2 + row.yellow
    case 'minutes':
      return row.minutes
    case 'goalsPerGame':
      return goalsPerGame(row)
    case 'games':
      return row.games
    case 'draws':
      return row.drawn
    case 'yellow':
      return row.yellow
    case 'red':
      return row.red
    case 'penalties':
      return row.penalties
    case 'penaltiesMissed':
      return row.penaltiesMissed
    case 'ownGoals':
      return row.ownGoals
    case 'saves':
      return row.saves
    case 'woodwork':
      return row.woodwork
    case 'kicksScored':
      return row.kicksScored
    case 'kicksMissed':
      return row.kicksMissed
    case 'kickSaves':
      return row.kickSaves
  }
}

/**
 * Players with something in the stat, best first. Wins break ties by fewer
 * games (a better record), goals per game by more games (a longer run), the
 * rest by goals and assists, then a stable id.
 */
export function rankDay(leaders: DayLeaders, stat: DayStat): DayPlayerRow[] {
  return leaders.rows
    .filter((row) =>
      stat === 'wins' || stat === 'games' ? row.games > 0 : statValue(row, stat) > 0,
    )
    .sort(
      (a, b) =>
        statValue(b, stat) - statValue(a, stat) ||
        (stat === 'wins' ? a.games - b.games : 0) ||
        (stat === 'goalsPerGame' ? b.games - a.games : 0) ||
        b.goals - a.goals ||
        b.assists - a.assists ||
        a.playerId.localeCompare(b.playerId),
    )
}

/** A pelada counts like a league: three for a win, one for a draw, a shoot-out or not. */
const dayPoints = { win: 3, draw: 1, loss: 0 }

/** No cards: a pelada does not settle places by discipline. */
const dayTiebreakers: Tiebreaker[] = ['wins', 'goalDifference', 'goalsFor', 'headToHead']

/** The day's teams as a league table. */
export type DayTable = {
  rows: TableRow[]
  /** Each team as its latest match remembers it, never as the session's teams are now. */
  teams: ReadonlyMap<TeamId, MatchSide>
  /** Finished matches the table counts. */
  games: number
  /**
   * Every team kept at least half its people from one of its matches to the
   * next, so a shirt still means a team. False after a redraw or when people
   * rotate one by one: the players' table then leads (architecture.md section 18, "The day's line").
   */
  stable: boolean
}

/**
 * Whether a team of the day kept at least half of the people it had in its
 * match before, in each of its matches. People are who started and who came
 * on, reforcos included, as `teamStory` counts them. A side with nobody known
 * (a score-only match) says nothing either way, so a day with no lineups is
 * stable.
 */
function keptTheirPeople(
  matches: readonly Match[],
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>,
): boolean {
  const before = new Map<TeamId, ReadonlySet<PlayerId>>()
  for (const match of matches) {
    const events = eventsByMatch.get(match.id) ?? []
    const played = participantsOf(match, events)
    for (const side of ['home', 'away'] as const) {
      const sheet = sideStart(match, events, side)
      if (!sheet) continue
      const people = new Set([...squadOf(sheet.lineup), ...played[side]])
      if (people.size === 0) continue
      const earlier = before.get(sheet.id)
      before.set(sheet.id, people)
      if (earlier === undefined) continue
      let kept = 0
      for (const playerId of earlier) if (people.has(playerId)) kept += 1
      if (kept * 2 < earlier.size) return false
    }
  }
  return true
}

/**
 * A team of the day is the id a match gives a side, kept across matches
 * even when who is in it changes. Live matches are left out, because
 * a score in progress is not a result.
 */
export function dayTable(
  matches: readonly Match[],
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>,
): DayTable {
  const teams = new Map<TeamId, MatchSide>()
  const games: { match: Match; result: { home: number; away: number } }[] = []
  const counted: Match[] = []
  for (const match of matches) {
    if (match.status !== 'finished' || match.context.kind !== 'session') continue
    counted.push(match)
    /* Insertion order is first appearance, which orders teams nothing separates. */
    teams.set(match.homeTeamId, match.context.sides.home)
    teams.set(match.awayTeamId, match.context.sides.away)
    games.push({ match, result: scoreOf(match, eventsByMatch.get(match.id) ?? []) })
  }
  return {
    rows: tableOf([...teams.keys()], games, {
      points: dayPoints,
      tiebreakers: dayTiebreakers,
    }),
    teams,
    games: games.length,
    stable: keptTheirPeople(counted, eventsByMatch),
  }
}

/**
 * Games of experience from days nobody logged match by match: turning up to a
 * finished session with no recorded matches is one game. Without this a group
 * that keeps it simple could never meet a "games played" entry rule.
 */
export function untrackedGames(
  playerId: PlayerId,
  attendances: readonly Attendance[],
  finishedSessionIds: ReadonlySet<SessionId>,
  matches: readonly Match[],
): number {
  const logged = new Set<SessionId>()
  for (const match of matches) {
    if (match.context.kind === 'session' && match.status === 'finished') {
      logged.add(match.context.sessionId)
    }
  }
  return attendances.filter(
    (row) =>
      row.playerId === playerId &&
      row.answer === 'in' &&
      row.present !== false &&
      finishedSessionIds.has(row.sessionId) &&
      !logged.has(row.sessionId),
  ).length
}

/** Show-up history of one player over finished sessions they said they would attend. */
export function showUpHistory(
  playerId: PlayerId,
  attendances: readonly Attendance[],
  finishedSessionIds: ReadonlySet<SessionId>,
): { showedUp: boolean }[] {
  return attendances
    .filter(
      (attendance) =>
        attendance.playerId === playerId &&
        attendance.answer === 'in' &&
        finishedSessionIds.has(attendance.sessionId),
    )
    .map((attendance) => ({ showedUp: attendance.present !== false }))
}

/** Assemble the facts an entry policy can ask about one person. */
export function trustProfileOf(input: {
  /** Their Person's (`accountFactsOf`), never the Player's own `account`. */
  account: AccountFacts
  vouched: boolean
  games: number
  history: readonly { showedUp: boolean }[]
  balance: number
}): TrustProfile {
  return {
    phone: input.account.claimed,
    identity: input.account.claimed && input.account.identityVerified,
    vouched: input.vouched,
    games: input.games,
    reliability: reliabilityOf(input.history),
    hasDebt: input.balance > 0,
  }
}
