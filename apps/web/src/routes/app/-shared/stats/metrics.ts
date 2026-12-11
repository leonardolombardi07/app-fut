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
import { metricIds, type MetricId } from './metric-ids'

/*
 * A metric is `null` where the data cannot say it: shown as a dash and kept
 * last in any order, never as zero.
 */

export { metricIds, type MetricId }

/** `duration`: minutes, as hours and minutes. `signedRate`: a rate that may be below zero. */
export type MetricFormat = 'count' | 'rate' | 'percent' | 'signed' | 'signedRate' | 'duration'

export type Metric = {
  id: MetricId
  label: MessageKey
  /** A table header's few letters. */
  short: MessageKey
  hint: MessageKey
  format: MetricFormat
  /** Goals let in, minutes it takes to score, defeats, cards. */
  lowerIsBetter?: true
  /** Counts only from the minimum number of games. */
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
  /* Over the same goals as the goals per game, so a day's total does not lift it. */
  contributionsPerGame: metric(
    'contributionsPerGame',
    'rate',
    (row) => perGame(row.goalsInGames + row.assists, row.games),
    { rate: true },
  ),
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
  goalsAgainstPerGame: metric(
    'goalsAgainstPerGame',
    'rate',
    (row) => perGame(row.goalsAgainst, row.games),
    { rate: true, lowerIsBetter: true },
  ),
  /*
   * More is better: the longer it takes to let one in. With none let in it is
   * a dash, as every rate per minute of nothing is, never infinity.
   */
  minutesPerGoalAgainst: metric(
    'minutesPerGoalAgainst',
    'duration',
    (row) => minutesPer(row.minutes, row.goalsAgainstTimed),
    { rate: true },
  ),
  cleanGames: metric(
    'cleanGames',
    'count',
    inGames((row) => row.cleanGames),
  ),
  goalDifference: metric(
    'goalDifference',
    'signed',
    inGames((row) => row.goalsFor - row.goalsAgainst),
  ),
  goalDifferencePerGame: metric(
    'goalDifferencePerGame',
    'signedRate',
    (row) => perGame(row.goalsFor - row.goalsAgainst, row.games),
    { rate: true },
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
 * The one catalogue of statistics: every view that shows a player's numbers
 * (the rankings' leaders, list and table, Voce, Mano a mano, the player's
 * page) lists them in this order and these families, and leaves one out only
 * for a reason written in `leftOut`.
 */
export const metricGroups = {
  presence: ['days', 'sessions', 'competitions', 'games', 'minutes'],
  results: ['won', 'drawn', 'lost', 'points', 'pointsRate', 'winRate', 'bestRun', 'currentRun'],
  attack: [
    'goals',
    'goalsPerGame',
    'assists',
    'assistsPerGame',
    'contributions',
    'contributionsPerGame',
    'minutesPerGoal',
    'minutesPerAssist',
    'minutesPerContribution',
    'hatTricks',
    'goalsFor',
  ],
  /* Everyone's first, on the pitch; then the keepers', in goal. */
  defence: [
    'goalsAgainst',
    'goalsAgainstPerGame',
    'minutesPerGoalAgainst',
    'cleanGames',
    'goalDifference',
    'goalDifferencePerGame',
    'cleanSheets',
    'concededPerGame',
  ],
  honours: ['crowns', 'bestGoals'],
  conduct: ['yellow', 'red'],
} as const satisfies Record<string, readonly MetricId[]>
export type MetricGroup = keyof typeof metricGroups
export const metricGroupIds: readonly MetricGroup[] = [
  'presence',
  'results',
  'attack',
  'defence',
  'honours',
  'conduct',
]

/* Every metric is in a family, or no view would show it: a new one fails here until placed. */
type Grouped = (typeof metricGroups)[MetricGroup][number]
export const everyMetricGrouped: [Exclude<MetricId, Grouped>] extends [never] ? true : false = true

export const metricOrder: readonly MetricId[] = metricGroupIds.flatMap(
  (group) => metricGroups[group],
)

/** The views that show players' numbers from the catalogue. */
export type MetricView = 'leaders' | 'list' | 'table' | 'you' | 'duel' | 'profile'

/** What a view leaves out of the catalogue; each one says why. */
const leftOut: Record<MetricView, readonly MetricId[]> = {
  /*
   * A draw is neither a feat nor a failure, so nobody leads it. Fewest
   * defeats, goals let in or cards is no feat either: whoever played least
   * would lead. Goals let in lead by their rates instead (per game, minutes
   * per goal), which ask for the minimum of games. The list and the table
   * still rank all of them, either way.
   */
  leaders: ['drawn', 'lost', 'goalsAgainst', 'yellow', 'red'],
  list: [],
  table: [],
  you: [],
  /* A draw is neither better nor worse: nobody can be ahead in it. */
  duel: ['drawn'],
  profile: [],
}

/** Where the numbers are counted: a group over a period, one pelada, one championship. */
export type MetricScope = 'group' | 'session' | 'competition'

/** What makes no sense where the numbers are counted; each says why. */
const outOfScope: Record<MetricScope, readonly MetricId[]> = {
  group: [],
  /*
   * One pelada is one day: everyone in it has one day, one pelada and no
   * championship, and its craque and golaco are the day's awards, not a
   * ranking.
   */
  session: ['days', 'sessions', 'competitions', 'crowns', 'bestGoals'],
  /*
   * One championship: everyone in it has it once and no pelada, and the
   * craque and golaco are elected only at a pelada. Its days stay: a
   * championship played over several days counts who came to each.
   */
  competition: ['sessions', 'competitions', 'crowns', 'bestGoals'],
}

/** Whether a statistic means something where the numbers are counted. */
export function inScope(scope: MetricScope, id: MetricId): boolean {
  return !outOfScope[scope].includes(id)
}

export type MetricFamily = { group: MetricGroup; ids: readonly MetricId[] }

/** The catalogue's families as a view shows them, in order; a family left empty is left out. */
export function metricFamiliesFor(
  view: MetricView,
  scope: MetricScope = 'group',
): readonly MetricFamily[] {
  const out = new Set([...leftOut[view], ...outOfScope[scope]])
  return metricGroupIds.flatMap((group) => {
    const ids = metricGroups[group].filter((id) => !out.has(id))
    return ids.length === 0 ? [] : [{ group, ids }]
  })
}

/** The catalogue as a view shows it, in order. */
export function metricsFor(view: MetricView, scope: MetricScope = 'group'): readonly MetricId[] {
  return metricFamiliesFor(view, scope).flatMap((family) => family.ids)
}

/** A keeper's games for what keepers let in, the timed games for a rate per minute. */
export function gamesFor(metric: Metric, row: PlayerStats): number {
  if (metric.id === 'concededPerGame') return row.keeperGames
  return metric.format === 'duration' ? row.timedGames : row.games
}

/**
 * A rate needs the minimum of peladas, and as many games of what it is
 * counted over, so a keeper of one match in goal does not lead the keepers.
 */
export function qualifies(metric: Metric, row: PlayerStats, minDays: number): boolean {
  return metric.rate !== true || (regular(row, minDays) && gamesFor(metric, row) >= minDays)
}

export type Ranked = { row: PlayerStats; value: number; place: number }

/** A count of nothing is no achievement and stays out; equal values are listed by name. */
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
