import {
  minutesPer,
  perGame,
  pointsRate,
  regular,
  sharedPlaces,
  winRate,
  type PlayerStats,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'

/*
 * Every number the rankings and the table show about a player, defined once so
 * both read the same thing. A metric is `null` where the data cannot say it:
 * shown as a dash and kept last in any order, never as zero.
 */

export const metricIds = [
  'days',
  'sessions',
  'competitions',
  'games',
  'minutes',
  'won',
  'drawn',
  'lost',
  'points',
  'pointsRate',
  'winRate',
  'goals',
  'goalsPerGame',
  'assists',
  'assistsPerGame',
  'contributions',
  'minutesPerGoal',
  'minutesPerAssist',
  'minutesPerContribution',
  'goalsFor',
  'goalsAgainst',
  'goalDifference',
  'cleanSheets',
  'concededPerGame',
  'crowns',
  'bestGoals',
  'bestRun',
  'currentRun',
  'hatTricks',
  'yellow',
  'red',
] as const
export type MetricId = (typeof metricIds)[number]

/** How a value is written. `duration`: minutes, as hours and minutes. */
export type MetricFormat = 'count' | 'rate' | 'percent' | 'signed' | 'duration'

export type Metric = {
  id: MetricId
  /** Full name, in headers' tooltips, cards and menus. */
  label: MessageKey
  /** A table header's few letters. */
  short: MessageKey
  /** What it means, for the header's tooltip. */
  hint: MessageKey
  format: MetricFormat
  /** Lower is better: goals let in. */
  lowerIsBetter?: true
  /** A rate: it counts only from the minimum number of games. */
  rate?: true
  value: (row: PlayerStats) => number | null
}

function metric(
  id: MetricId,
  format: MetricFormat,
  value: Metric['value'],
  options: { rate?: true; lowerIsBetter?: true } = {},
): Metric {
  return {
    id,
    label: `stats.metric.${id}`,
    short: `stats.metric.${id}.short`,
    hint: `stats.metric.${id}.hint`,
    format,
    value,
    ...options,
  }
}

/** A count known only from matches with lineups. */
function inGames(count: (row: PlayerStats) => number): Metric['value'] {
  return (row) => (row.games === 0 ? null : count(row))
}

export const metrics: Record<MetricId, Metric> = {
  days: metric('days', 'count', (row) => row.days),
  sessions: metric('sessions', 'count', (row) => row.sessions),
  competitions: metric('competitions', 'count', (row) => row.competitions),
  games: metric('games', 'count', (row) => row.games),
  /* Unknown, not zero, for someone none of whose games was timed. */
  minutes: metric('minutes', 'duration', (row) => (row.timedGames === 0 ? null : row.minutes)),
  won: metric(
    'won',
    'count',
    inGames((row) => row.won),
  ),
  drawn: metric(
    'drawn',
    'count',
    inGames((row) => row.drawn),
  ),
  lost: metric(
    'lost',
    'count',
    inGames((row) => row.lost),
    { lowerIsBetter: true },
  ),
  points: metric(
    'points',
    'count',
    inGames((row) => row.points),
  ),
  pointsRate: metric('pointsRate', 'percent', (row) => pointsRate(row), { rate: true }),
  winRate: metric('winRate', 'percent', winRate, { rate: true }),
  goals: metric('goals', 'count', (row) => row.goals),
  goalsPerGame: metric('goalsPerGame', 'rate', (row) => perGame(row.goalsInGames, row.games), {
    rate: true,
  }),
  assists: metric('assists', 'count', (row) => row.assists),
  assistsPerGame: metric('assistsPerGame', 'rate', (row) => perGame(row.assists, row.games), {
    rate: true,
  }),
  contributions: metric('contributions', 'count', (row) => row.goals + row.assists),
  minutesPerGoal: metric(
    'minutesPerGoal',
    'duration',
    (row) => minutesPer(row.minutes, row.goalsTimed),
    { rate: true, lowerIsBetter: true },
  ),
  minutesPerAssist: metric(
    'minutesPerAssist',
    'duration',
    (row) => minutesPer(row.minutes, row.assistsTimed),
    { rate: true, lowerIsBetter: true },
  ),
  minutesPerContribution: metric(
    'minutesPerContribution',
    'duration',
    (row) => minutesPer(row.minutes, row.goalsTimed + row.assistsTimed),
    { rate: true, lowerIsBetter: true },
  ),
  goalsFor: metric(
    'goalsFor',
    'count',
    inGames((row) => row.goalsFor),
  ),
  goalsAgainst: metric(
    'goalsAgainst',
    'count',
    inGames((row) => row.goalsAgainst),
    {
      lowerIsBetter: true,
    },
  ),
  goalDifference: metric(
    'goalDifference',
    'signed',
    inGames((row) => row.goalsFor - row.goalsAgainst),
  ),
  cleanSheets: metric('cleanSheets', 'count', (row) =>
    row.keeperGames === 0 ? null : row.cleanSheets,
  ),
  concededPerGame: metric(
    'concededPerGame',
    'rate',
    (row) => perGame(row.conceded, row.keeperGames),
    { rate: true, lowerIsBetter: true },
  ),
  crowns: metric('crowns', 'count', (row) => row.crowns),
  bestGoals: metric('bestGoals', 'count', (row) => row.bestGoals),
  bestRun: metric(
    'bestRun',
    'count',
    inGames((row) => row.bestRun),
  ),
  currentRun: metric(
    'currentRun',
    'count',
    inGames((row) => row.currentRun),
  ),
  hatTricks: metric('hatTricks', 'count', (row) => row.hatTricks),
  yellow: metric('yellow', 'count', (row) => row.yellow, { lowerIsBetter: true }),
  red: metric('red', 'count', (row) => row.red, { lowerIsBetter: true }),
}

/**
 * The games a rate is counted over: a keeper's games for what keepers let in,
 * the timed games for a rate per minute.
 */
export function gamesFor(metric: Metric, row: PlayerStats): number {
  if (metric.id === 'concededPerGame') return row.keeperGames
  return metric.format === 'duration' ? row.timedGames : row.games
}

/**
 * Whether a row's value takes part in an order by this metric: a rate needs
 * the minimum of peladas, and as many games of what it is counted over, so a
 * keeper of one match in goal does not lead the keepers.
 */
export function qualifies(metric: Metric, row: PlayerStats, minDays: number): boolean {
  return metric.rate !== true || (regular(row, minDays) && gamesFor(metric, row) >= minDays)
}

export type Ranked = { row: PlayerStats; value: number; place: number }

/**
 * The rows a ranking by this metric lists, best first, with shared places.
 * A count of nothing is no achievement and stays out; equal values are listed
 * by name.
 */
export function rank(
  rows: Iterable<PlayerStats>,
  metric: Metric,
  minGames: number,
  nameOf: (row: PlayerStats) => string,
): Ranked[] {
  const listed: { row: PlayerStats; value: number; name: string }[] = []
  for (const row of rows) {
    const value = metric.value(row)
    if (value === null || !qualifies(metric, row, minGames)) continue
    const counted = metric.format === 'count' || metric.format === 'duration'
    if (counted && metric.lowerIsBetter !== true && value <= 0) continue
    listed.push({ row, value, name: nameOf(row) })
  }
  const direction = metric.lowerIsBetter === true ? 1 : -1
  listed.sort((a, b) => direction * (a.value - b.value) || collator.compare(a.name, b.name))
  const places = sharedPlaces(listed.map((entry) => entry.value))
  return listed.map((entry, index) => ({
    row: entry.row,
    value: entry.value,
    place: places[index] ?? index + 1,
  }))
}

const collator = new Intl.Collator('pt-BR')
