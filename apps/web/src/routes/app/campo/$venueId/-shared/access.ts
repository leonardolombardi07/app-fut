import { managesVenue, mayEditVenue, type GroupId, type Venue } from '@repo/domain'
import { useMemo } from 'react'
import { useClubs, useGroups, useMembershipsOf, useViewer } from '@/lib/data'

/** What the viewer is to a venue. Computed once per screen and passed down. */
export type VenueAccess = {
  /**
   * May change the page: its club's managers once claimed, else who added it
   * and the admins of the groups that play there.
   */
  editable: boolean
  /** Manages its club: answers bookings and holds courts for the venue itself. */
  manages: boolean
  /** The groups the viewer organizes: the ones they may book for. */
  adminOf: readonly GroupId[]
}

/** By the domain's rules, which the API checks too. */
export function useVenueAccess(venue: Pick<Venue, 'id' | 'claim' | 'addedBy'>): VenueAccess {
  const viewer = useViewer()
  const memberships = useMembershipsOf(viewer.playerId)
  const groups = useGroups()
  const clubs = useClubs()
  return useMemo(() => {
    const adminOf = memberships.flatMap((membership) =>
      membership.role === 'admin' ? [membership.groupId] : [],
    )
    const runs = new Set(adminOf)
    const managerOf = clubs.filter((club) => club.managers.includes(viewer.playerId))
    return {
      editable: mayEditVenue(
        venue,
        viewer.playerId,
        groups.filter((group) => runs.has(group.id)),
        managerOf,
      ),
      manages: managesVenue(venue, managerOf),
      adminOf,
    }
  }, [venue, memberships, groups, clubs, viewer.playerId])
}
