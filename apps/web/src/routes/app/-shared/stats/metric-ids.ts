/*
 * The metrics' names alone. Apart from `metrics.ts`, which reads the statistics
 * engine: the group's statistics route needs only the names for its address,
 * and a route's search schema is loaded with the app's first script.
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
