import { type GroupId } from '@repo/domain'
import { useViewer } from './persona'
import { useMemberships } from './queries'
import { useReady } from './ready'

/**
 * Whether the viewer stands in a group: a member of any role. A group's form,
 * bonds and history are its members' alone (read rule 1), so a player hired
 * from outside for one of its days is not asked them: the API would refuse
 * (`groupFor`), and a refusal must not take their day down. Waits for the
 * memberships, so a group not there yet never reads as "outside".
 */
export function useInGroup(groupId: GroupId): boolean {
  useReady('memberships', 'players')
  const viewer = useViewer()
  const memberships = useMemberships(groupId)
  const self = viewer.playerInGroup(groupId)
  return memberships.some((row) => row.playerId === self)
}
