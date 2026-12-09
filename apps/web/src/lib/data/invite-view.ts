import { type InviteId, type QueryResult } from '@repo/domain'
import { useMemo } from 'react'
import { useNamedQueries } from './named-queries'

/**
 * What an invite link shows whoever holds it, from any group: answered by the
 * API (`invite`), with display names only and only while the link is open,
 * since a list gives an outsider nothing of the group. Waits for its answer.
 */
export function useInviteView(inviteId: InviteId): QueryResult<'invite'> {
  const inputs = useMemo(() => [{ inviteId }], [inviteId])
  const [answer] = useNamedQueries('invite', inputs)
  return answer ?? { state: 'missing' }
}
