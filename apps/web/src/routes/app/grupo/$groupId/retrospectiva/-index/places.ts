import { type PlayerId } from '@repo/domain'
import { metrics, type MetricId } from '../../../../-shared/stats/metrics'
import { type Rankings } from '../../../../-shared/stats/rankings'

/*
 * Where someone stands in the group's own rankings of the year, read from the
 * lists the Rankings tab shows, so the story never claims a place that tab
 * does not give.
 */

export type Place = { id: MetricId; place: number; value: number; of: number }

/** What is worth telling, the rarer first: equal places keep this order. */
const told: readonly MetricId[] = [
  'crowns',
  'bestGoals',
  'goals',
  'assists',
  'cleanSheets',
  'hatTricks',
  'pointsRate',
  'won',
  'bestRun',
  'contributionsPerGame',
  'days',
  'minutes',
]

/** The last place worth telling. */
const lastTold = 5
/** A place shared by more people than this says nothing of any of them. */
const mostSharing = 3
/** A ranking of fewer people is no contest. */
const fewestRanked = 4
/** The most places one screen shows. */
const mostPlaces = 5

export function placesOf(rankings: Rankings, playerId: PlayerId): Place[] {
  return told
    .flatMap((id) => {
      const ranked = rankings.of(id)
      const own = ranked.find((each) => each.row.playerId === playerId)
      if (own === undefined || own.place > lastTold || ranked.length < fewestRanked) return []
      if (ranked.filter((each) => each.place === own.place).length > mostSharing) return []
      return [{ id, place: own.place, value: own.value, of: ranked.length }]
    })
    .sort((a, b) => a.place - b.place)
    .slice(0, mostPlaces)
}

/**
 * Where one figure of the story puts them in the group: the place in the same
 * ranking the Rankings tab lists, how many share it, and how many it is ahead of.
 */
export type Standing = { place: number; of: number; sharing: number; ahead: number }

/** The figures the story tells a place for; each names the ranking it is read from. */
export type StandingId =
  | 'sessions'
  | 'days'
  | 'games'
  | 'won'
  | 'pointsRate'
  | 'bestRun'
  | 'minutes'
  | 'goals'
  | 'assists'
  | 'goalsPerGame'
  | 'minutesPerGoal'
  | 'hatTricks'
  | 'cleanSheets'
  | 'concededPerGame'
  | 'crowns'
  | 'bestGoals'

export type Standings = (id: StandingId) => Standing | undefined

/** Below this many ahead of, the lower half's kinder line says too little; it is left out. */
const fewestAhead = 3

/**
 * A place worth telling beside a figure, or `undefined`. The ranking's own
 * rules decide who is in it (a count of nothing stays out, a rate asks for
 * the minimum of games), so a 1-game 100% never leads. A ranking of fewer
 * than `fewestRanked` is no contest, and a place shared by more than
 * `mostSharing` says nothing. The upper half is told by its place; below it
 * only how many it is ahead of, and only from `fewestAhead`; the bottom never.
 */
function standingIn(rankings: Rankings, id: StandingId, playerId: PlayerId): Standing | undefined {
  const ranked = rankings.of(id)
  if (ranked.length < fewestRanked) return undefined
  const own = ranked.find((each) => each.row.playerId === playerId)
  if (own === undefined) return undefined
  const sharing = ranked.filter((each) => each.place === own.place).length
  if (sharing > mostSharing) return undefined
  const standing = {
    place: own.place,
    of: ranked.length,
    sharing,
    ahead: ranked.filter((each) => each.place > own.place).length,
  }
  return toldByPlace(standing) || standing.ahead >= fewestAhead ? standing : undefined
}

/** Whether the line tells the place itself, or only how many it is ahead of. */
export function toldByPlace(standing: Standing): boolean {
  return standing.place <= Math.ceil(standing.of / 2)
}

/** Every figure's place, read from the rankings the story already holds. */
export function standingsOf(rankings: Rankings, playerId: PlayerId): Standings {
  const known = new Map<StandingId, Standing | undefined>()
  return (id) => {
    if (!known.has(id)) known.set(id, standingIn(rankings, id, playerId))
    return known.get(id)
  }
}

export type Style = 'star' | 'wall' | 'scorer' | 'creator' | 'winner' | 'present' | 'squad'

const styleOfMetric: Partial<Record<MetricId, Style>> = {
  crowns: 'star',
  cleanSheets: 'wall',
  goals: 'scorer',
  assists: 'creator',
  pointsRate: 'winner',
  days: 'present',
}

/** The year in a word: the name of their best place. No podium, still part of the squad. */
export function styleOf(places: readonly Place[]): { style: Style; from: Place | undefined } {
  for (const place of places) {
    const style = styleOfMetric[place.id]
    if (style !== undefined && place.place <= 3) return { style, from: place }
  }
  return { style: 'squad', from: undefined }
}

export function metricOf(place: Place) {
  return metrics[place.id]
}
