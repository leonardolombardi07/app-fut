import { type GroupId, type QueryResult, type SeriesId } from '@repo/domain'
import { useMemo } from 'react'
import { useNamedQueries } from './named-queries'

export type SeriesTable = QueryResult<'seriesTable'>

/**
 * A group's league as the API serves it (`seriesTable`): each season's
 * divisions with their champion and final order, and the next season once
 * the last is settled. Waits for the answer; a failure throws to the
 * screen's boundary.
 */
export function useSeriesTable(seriesId: SeriesId, groupId: GroupId): SeriesTable {
  const inputs = useMemo(() => [{ seriesId, groupId }], [seriesId, groupId])
  const [answer] = useNamedQueries('seriesTable', inputs)
  if (answer === undefined) throw new Error('seriesTable: no answer')
  return answer
}
