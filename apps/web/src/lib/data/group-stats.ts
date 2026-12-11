import {
  groupStatsFrom,
  playersFrom,
  type GroupStats,
  type PlayerHistoryDay,
  type PlayerId,
  type PlayerStats,
  type QueryInput,
  type QueryResult,
  type StatsOptions,
} from '@repo/domain'
import { useDeferredValue } from 'react'
import { useNamedQueries } from './named-queries'

/**
 * A group's statistics as the server counts them from its finished days
 * (`groupStats`): what was asked, read as the screens read it.
 */
export type ServedStats = {
  stats: GroupStats
  /** The whole history's players, whatever the period. Absent with no period, or for `players`. */
  allTime: ReadonlyMap<PlayerId, PlayerStats> | undefined
  /** Newest first. */
  years: readonly number[]
  /** The asked player's days, as their games list reads them; absent without `playerId`. */
  history: readonly PlayerHistoryDay[] | undefined
  everPlayed: boolean
  /** Only then are championship games worth offering. */
  hasCompetitions: boolean
  /** What can be picked in the period, whatever is picked. */
  options: StatsOptions
}

type Answer = QueryResult<'groupStats'>

/* One reading per answer: a screen and the player opened beside it get the same maps. */
const read = new WeakMap<Answer, ServedStats>()

function readAnswer(answer: Answer): ServedStats {
  const known = read.get(answer)
  if (known !== undefined) return known
  const served: ServedStats = {
    stats: groupStatsFrom(answer.stats),
    allTime: answer.allTime === undefined ? undefined : playersFrom(answer.allTime),
    years: answer.years,
    history: answer.history,
    everPlayed: answer.everPlayed,
    hasCompetitions: answer.hasCompetitions,
    options: answer.options,
  }
  read.set(answer, served)
  return served
}

/**
 * Asked again when a pelada is finished; what else moves them shows within
 * the half minute (`answeredFrom` in `named-queries.ts`). A new pick keeps the
 * numbers drawn until its answer comes, rather than dropping the screen back
 * to its skeleton.
 */
export function useGroupStats(input: QueryInput<'groupStats'>): ServedStats {
  const asked = useDeferredValue(input)
  const [answer] = useNamedQueries('groupStats', [asked])
  return readAnswer(answer)
}
