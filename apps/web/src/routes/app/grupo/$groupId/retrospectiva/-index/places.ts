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
