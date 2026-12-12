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
import { useDeferredValue, useMemo } from 'react'
import { useAskAhead, useNamedQueries } from './named-queries'
import { useReady } from './ready'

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
type DayAnswer = NonNullable<Answer['history']>[number]

/* The wire leaves out what is absent; the games list reads it as `undefined`. */
function dayFrom(day: DayAnswer): PlayerHistoryDay {
  return {
    ...day,
    session: day.session,
    competition: day.competition,
    matches: day.matches.map((played) => ({
      ...played,
      teams: { home: played.teams.home, away: played.teams.away },
      side: played.side,
      minutes: played.minutes,
    })),
  }
}

/* One reading per answer: a screen and the player opened beside it get the same maps. */
const read = new WeakMap<Answer, ServedStats>()

function readAnswer(answer: Answer): ServedStats {
  const known = read.get(answer)
  if (known !== undefined) return known
  const served: ServedStats = {
    stats: groupStatsFrom(answer.stats),
    allTime: answer.allTime === undefined ? undefined : playersFrom(answer.allTime),
    years: answer.years,
    history: answer.history?.map(dayFrom),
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
 * to its skeleton; another player or group waits for its own.
 */
/** Asks for the statistics without waiting, so they travel with a screen's other answers. */
export function useAskGroupStats(input: QueryInput<'groupStats'>): void {
  useAskAhead('groupStats', input)
}

export function useGroupStats(input: QueryInput<'groupStats'>): ServedStats {
  useReady('memberships')
  const deferred = useDeferredValue(input)
  /* Another group, player or cut is another question: its screen waits rather than drawing the last one's numbers. */
  const asked =
    deferred.groupId === input.groupId &&
    deferred.playerId === input.playerId &&
    deferred.detail === input.detail
      ? deferred
      : input
  const inputs = useMemo(() => [asked], [asked])
  const [answer] = useNamedQueries('groupStats', inputs)
  if (answer === undefined) throw new Error('groupStats: no answer')
  return readAnswer(answer)
}
