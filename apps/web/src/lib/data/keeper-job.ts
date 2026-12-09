import { type OpenCallId, type QueryResult } from '@repo/domain'
import { useMemo } from 'react'
import { useNamedQueries } from './named-queries'

/**
 * Who runs the day for someone hired through a pelada's call, from any group:
 * answered by the API (`keeperJob`), with each organizer's contact as their
 * own settings show it to the hired person, since a list gives an outsider
 * nothing of the group. Waits for its answer.
 */
export function useKeeperJob(callId: OpenCallId): QueryResult<'keeperJob'> {
  const inputs = useMemo(() => [{ callId }], [callId])
  const [answer] = useNamedQueries('keeperJob', inputs)
  return answer ?? { state: 'none' }
}
