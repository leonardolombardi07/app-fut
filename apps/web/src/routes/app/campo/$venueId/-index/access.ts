import { mayEditVenue, type Venue } from '@repo/domain'
import { useGroups, useMembershipsOf, useViewer } from '@/lib/data'

/**
 * Whether the viewer may edit this venue, by the domain's rule: unclaimed,
 * and they run a group that usually plays there. The API checks the same.
 */
export function useMayEdit(venue: Pick<Venue, 'id' | 'claim'>): boolean {
  const viewer = useViewer()
  const memberships = useMembershipsOf(viewer.playerId)
  const groups = useGroups()
  const runs = new Set(
    memberships.flatMap((membership) => (membership.role === 'admin' ? [membership.groupId] : [])),
  )
  return mayEditVenue(
    venue,
    groups.filter((group) => runs.has(group.id)),
  )
}
