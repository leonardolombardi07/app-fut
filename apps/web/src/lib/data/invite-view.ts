import { type InviteId, type PlayerId, type QueryResult } from '@repo/domain'
import { useMemo } from 'react'
import { useNamedQueries } from './named-queries'

/**
 * What an invite link shows whoever holds it, from any group: answered by the
 * API (`invite`), with display names only and only while the link is open,
 * since a list gives an outsider nothing of the group. `joinedAs`, the player
 * this browser joined as, adds their own place. Waits for its answer.
 */
export function useInviteView(inviteId: InviteId, joinedAs?: PlayerId): QueryResult<'invite'> {
  const inputs = useMemo(
    () => [joinedAs === undefined ? { inviteId } : { inviteId, playerId: joinedAs }],
    [inviteId, joinedAs],
  )
  const [answer] = useNamedQueries('invite', inputs)
  return answer ?? { state: 'missing' }
}
