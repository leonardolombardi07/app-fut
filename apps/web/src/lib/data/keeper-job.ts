import {
  takesPrice,
  type KeeperView,
  type OpenCallId,
  type QueryResult,
  type SessionId,
} from '@repo/domain'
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

const askedOnce = [{}]
const notAsked: [] = []

/**
 * Whether the viewer was hired from outside as the goalkeeper of this pelada,
 * and then what its group opens to them (`KeeperView`): `none` when they were
 * not. Asks nothing unless `asked`, so a member's screens pay for nothing.
 * Both builds answer it alike, by query: an outsider reads no list of the
 * group's.
 */
export function useKeeperHire(sessionId: SessionId, asked: boolean): KeeperView | 'none' {
  const [mine] = useNamedQueries('myCalls', asked ? askedOnce : notAsked)
  const callId = mine?.calls.find(
    (call) =>
      call.kind === 'session' &&
      call.sessionId === sessionId &&
      takesPrice(call) &&
      call.mine?.status === 'accepted',
  )?.id
  const inputs = useMemo(() => (callId === undefined ? notAsked : [{ callId }]), [callId])
  const [job] = useNamedQueries('keeperJob', inputs)
  if (job?.state !== 'booked') return 'none'
  return job.day ? 'day' : 'job'
}
