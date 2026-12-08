/*
 * Apart from `metrics.ts`, which reads the statistics engine: the Jogadores
 * search schema needs only the names, and it loads with the first script.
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
  'contributionsPerGame',
  'minutesPerGoal',
  'minutesPerAssist',
  'minutesPerContribution',
  'goalsFor',
  'goalsAgainst',
  'goalsAgainstPerGame',
  'minutesPerGoalAgainst',
  'cleanGames',
  'goalDifference',
  'goalDifferencePerGame',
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
