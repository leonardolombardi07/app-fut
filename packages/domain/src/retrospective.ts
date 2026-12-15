import { type CompetitionId, type PlayerId, type TeamId } from './ids'
import {
  leaders,
  minutesPer,
  occasionKey,
  perGame,
  pointsRate,
  type DayStats,
  type GroupStats,
  type OccasionKey,
  type PlayerStats,
} from './group-stats'
import { playerStory, type PlayerStory } from './group-awards'
import { teamRoster } from './competition'
import { type PlayerHistoryDay, type PlayerMatch } from './player-history'
import { type Position } from './player'
import { calendarDay } from './schedule'

/*
 * One player's year in a group, told in chapters (architecture.md section 27,
 * "The retrospective"). A reading of `groupStats` and `playerHistory` already
 * cut to the year, so no number here can disagree with the statistics; what
 * the year's logging cannot say is an absent chapter, never a zero. Nothing of
 * money, trust, reviews or ties between players is an input.
 */

export const retrospectiveMonths = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const

/** One day of the group's year, for the calendar. */
export type RetrospectiveDay = {
  key: OccasionKey
  /** `YYYY-MM-DD`, on the day's own clock. */
  day: string
  /** 0 is January. */
  month: number
  played: boolean
}

export type RetrospectivePresence = {
  /** Peladas they were at, of those whose logging says who was. */
  peladas: number
  groupPeladas: number
  /** Championship match days they played. */
  matchDays: number
  /** Dated days, oldest first: the group's peladas and their own match days. */
  calendar: readonly RetrospectiveDay[]
  /** Peladas in a row without missing one, the longest. */
  longestStreak: number
}

export type RetrospectiveResults = {
  games: number
  won: number
  drawn: number
  lost: number
  /** Aproveitamento, a percentage. */
  rate: number
  bestRun: number
  /** From the matches the clock timed; absent when none was. */
  minutes: number | undefined
}

export type RetrospectiveMonth = { month: number; goals: number; assists: number }

export type RetrospectiveAttack = {
  goals: number
  assists: number
  hatTricks: number
  /** `null` with no game a lineup puts them in. */
  perGame: number | null
  minutesPerGoal: number | null
  /** The twelve months, from the days with a date. */
  months: readonly RetrospectiveMonth[]
}

export type RetrospectiveGoal = { games: number; cleanSheets: number; conceded: number }

export type RetrospectiveBestDay = {
  day: PlayerHistoryDay
  /** What made it the best: goals and assists or, with none all year, wins. */
  by: 'contributions' | 'wins'
}

export type RetrospectiveBestGame = {
  day: PlayerHistoryDay
  game: PlayerMatch
  by: 'contributions' | 'margin'
}

export type RetrospectivePosition = { position: Position; games: number }

export type RetrospectiveHonours = {
  /** Best player of the day, and best goal of the day, by the group's polls. */
  crowns: number
  bestGoals: number
  /** Championships their team won. */
  titles: readonly { competitionId: CompetitionId; name: string }[]
}

/** What a championship's facts say of its end (`groupFacts`). */
export type RetrospectiveChampionship = {
  competitionId: CompetitionId
  champion?: TeamId | undefined
  /** The last game played. */
  last?: string | undefined
}

export type Retrospective = {
  row: PlayerStats
  presence: RetrospectivePresence | undefined
  results: RetrospectiveResults | undefined
  attack: RetrospectiveAttack | undefined
  goal: RetrospectiveGoal | undefined
  bestDay: RetrospectiveBestDay | undefined
  bestGame: RetrospectiveBestGame | undefined
  partners:
    Pick<PlayerStory, 'closestPartners' | 'bestPartners' | 'feeders' | 'targets'> | undefined
  rivals: Pick<PlayerStory, 'nemeses' | 'victims'> | undefined
  /** Most played first. */
  positions: readonly RetrospectivePosition[] | undefined
  honours: RetrospectiveHonours | undefined
}

export type RetrospectiveInput = {
  /** The group's statistics over the year, pairs and rivalries included. */
  stats: GroupStats
  /** The player's days of the same answer, oldest first. */
  history: readonly PlayerHistoryDay[]
  playerId: PlayerId
  /** The sample a partner or a rival needs, in games: the statistics' own minimum. */
  minGames: number
  /** The group's clock, which its peladas' dates are read on. */
  timeZone: string
  year: number
  championships: readonly RetrospectiveChampionship[]
}

/** The calendar day of one of the group's days; `undefined` for undated games. */
function dateOf(
  day: Pick<DayStats, 'occasion' | 'startsAt'>,
  timeZone: string,
): string | undefined {
  if (day.occasion.kind === 'competition') return day.occasion.day ?? undefined
  return day.startsAt === null ? undefined : calendarDay(Date.parse(day.startsAt), timeZone)
}

/** The years a player has something in, newest first, from their days of the whole history. */
export function retrospectiveYears(
  history: readonly PlayerHistoryDay[],
  timeZone: string,
): readonly number[] {
  const years = history.flatMap((day) => {
    const date = dateOf(day, timeZone)
    return date === undefined ? [] : [Number(date.slice(0, 4))]
  })
  return [...new Set(years)].sort((a, b) => b - a)
}

function monthOf(date: string): number {
  return Number(date.slice(5, 7)) - 1
}

function presenceOf(
  stats: GroupStats,
  row: PlayerStats,
  timeZone: string,
): RetrospectivePresence | undefined {
  /* A pelada nobody is known to have played says nothing about who missed it. */
  const known = new Set<OccasionKey>()
  for (const other of stats.players.values()) for (const key of other.occasions) known.add(key)
  const calendar: RetrospectiveDay[] = []
  let peladas = 0
  let groupPeladas = 0
  let streak = 0
  let longestStreak = 0
  for (const day of stats.days) {
    const key = occasionKey(day.occasion)
    const played = row.occasions.has(key)
    if (day.occasion.kind === 'session') {
      if (!known.has(key)) continue
      groupPeladas += 1
      if (played) peladas += 1
      streak = played ? streak + 1 : 0
      longestStreak = Math.max(longestStreak, streak)
    } else if (!played) {
      /* Nobody misses a championship they are not in. */
      continue
    }
    const date = dateOf(day, timeZone)
    if (date !== undefined) calendar.push({ key, day: date, month: monthOf(date), played })
  }
  if (row.days === 0) return undefined
  return { peladas, groupPeladas, matchDays: row.days - row.sessions, calendar, longestStreak }
}

function resultsOf(row: PlayerStats): RetrospectiveResults | undefined {
  const rate = pointsRate(row)
  if (rate === null) return undefined
  return {
    games: row.games,
    won: row.won,
    drawn: row.drawn,
    lost: row.lost,
    rate,
    bestRun: row.bestRun,
    minutes: row.timedGames === 0 ? undefined : row.minutes,
  }
}

function attackOf(
  row: PlayerStats,
  history: readonly PlayerHistoryDay[],
  timeZone: string,
): RetrospectiveAttack | undefined {
  if (row.goals + row.assists === 0) return undefined
  const months = retrospectiveMonths.map((month) => ({ month, goals: 0, assists: 0 }))
  for (const day of history) {
    const date = dateOf(day, timeZone)
    const month = date === undefined ? undefined : months[monthOf(date)]
    if (month === undefined) continue
    month.goals += day.totals.goals
    month.assists += day.totals.assists
  }
  return {
    goals: row.goals,
    assists: row.assists,
    hatTricks: row.hatTricks,
    perGame: perGame(row.goalsInGames, row.games),
    minutesPerGoal: minutesPer(row.minutes, row.goalsTimed),
    months,
  }
}

/** The first of equals stands until beaten, as the statistics' records do. */
function firstBest<T>(rows: readonly T[], compare: (a: T, b: T) => number): T | undefined {
  return leaders(rows, compare)[0]
}

function contributions(row: { goals: number; assists: number }): number {
  return row.goals + row.assists
}

function bestDayOf(history: readonly PlayerHistoryDay[]): RetrospectiveBestDay | undefined {
  const best = firstBest(
    history.filter((day) => contributions(day.totals) > 0),
    (a, b) =>
      contributions(b.totals) - contributions(a.totals) ||
      b.totals.goals - a.totals.goals ||
      b.totals.won - a.totals.won,
  )
  if (best) return { day: best, by: 'contributions' }
  const winning = firstBest(
    history.filter((day) => day.totals.won > 0),
    (a, b) => b.totals.won - a.totals.won || a.totals.lost - b.totals.lost,
  )
  return winning === undefined ? undefined : { day: winning, by: 'wins' }
}

/** Goals ahead at the end, from the player's side. */
function marginOf(game: PlayerMatch): number {
  if (game.side === undefined) return 0
  const { home, away } = game.score
  return game.side === 'home' ? home - away : away - home
}

/**
 * The game with most goals and assists of theirs, two at least; else the
 * widest win. One goal in a game is most goals ever scored: nothing to frame.
 */
function bestGameOf(history: readonly PlayerHistoryDay[]): RetrospectiveBestGame | undefined {
  const games = history.flatMap((day) =>
    day.matches.flatMap((game) => (game.result === null ? [] : [{ day, game }])),
  )
  const best = firstBest(
    games.filter(({ game }) => contributions(game) >= 2),
    (a, b) =>
      contributions(b.game) - contributions(a.game) ||
      b.game.goals - a.game.goals ||
      marginOf(b.game) - marginOf(a.game),
  )
  if (best) return { ...best, by: 'contributions' }
  const widest = firstBest(
    games.filter(({ game }) => game.result === 'won' && marginOf(game) > 0),
    (a, b) => marginOf(b.game) - marginOf(a.game),
  )
  return widest === undefined ? undefined : { ...widest, by: 'margin' }
}

function positionsPlayed(
  history: readonly PlayerHistoryDay[],
): readonly RetrospectivePosition[] | undefined {
  const games = new Map<Position, number>()
  for (const day of history) {
    for (const { position } of day.matches) {
      if (position !== undefined) games.set(position, (games.get(position) ?? 0) + 1)
    }
  }
  if (games.size === 0) return undefined
  return [...games]
    .map(([position, count]) => ({ position, games: count }))
    .sort((a, b) => b.games - a.games)
}

function honoursOf(input: RetrospectiveInput, row: PlayerStats): RetrospectiveHonours | undefined {
  const { history, championships, year } = input
  const titles: { competitionId: CompetitionId; name: string }[] = []
  for (const { competitionId, champion, last } of championships) {
    if (champion === undefined || last === undefined) continue
    /* Won in the year it ended, on the championship's clock, by who played it. */
    const competition = history.find((day) => day.competition?.id === competitionId)?.competition
    if (competition === undefined) continue
    const ended = calendarDay(Date.parse(last), competition.timeZone)
    if (Number(ended.slice(0, 4)) !== year) continue
    const team = competition.teams.find((each) => each.id === champion)
    if (team !== undefined && teamRoster(team).includes(input.playerId)) {
      titles.push({ competitionId, name: competition.name })
    }
  }
  if (row.crowns + row.bestGoals + titles.length === 0) return undefined
  return { crowns: row.crowns, bestGoals: row.bestGoals, titles }
}

/** Two games make a coincidence, not a partner or a rival, however short the year was. */
const fewestTogether = 3

/** `undefined` for someone with nothing logged in the year. */
export function retrospectiveOf(input: RetrospectiveInput): Retrospective | undefined {
  const { stats, history, playerId, minGames, timeZone } = input
  const row = stats.players.get(playerId)
  if (row === undefined) return undefined
  const people = playerStory(stats, playerId, Math.max(minGames, fewestTogether))
  const { closestPartners, bestPartners, feeders, targets } = people
  /* The least bad of the rest is no rival: a rivalry has a losing side. */
  const nemeses = people.nemeses.filter((each) => each.lost >= 2 && each.lost > each.won)
  const victims = people.victims.filter((each) => each.won >= 2 && each.won > each.lost)
  return {
    row,
    presence: presenceOf(stats, row, timeZone),
    results: resultsOf(row),
    attack: attackOf(row, history, timeZone),
    goal:
      row.keeperGames === 0
        ? undefined
        : { games: row.keeperGames, cleanSheets: row.cleanSheets, conceded: row.conceded },
    bestDay: bestDayOf(history),
    bestGame: bestGameOf(history),
    partners:
      closestPartners.length + bestPartners.length + feeders.length + targets.length === 0
        ? undefined
        : { closestPartners, bestPartners, feeders, targets },
    rivals: nemeses.length + victims.length === 0 ? undefined : { nemeses, victims },
    positions: positionsPlayed(history),
    honours: honoursOf(input, row),
  }
}
