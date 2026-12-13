import { managesVenue, mayEditVenue, type GroupId, type Venue } from '@repo/domain'
import { useMemo } from 'react'
import { useOwnSubjects, useClubs, useGroups, useMembershipsOf, useViewer } from '@/lib/data'

/** Computed once per screen and passed down. */
export type VenueAccess = {
  /** Its club's managers once claimed, else who added it and the admins of the groups that play there. */
  editable: boolean
  /** Answers bookings and holds courts for the venue itself. */
  manages: boolean
  /** The groups the viewer may book for. */
  adminOf: readonly GroupId[]
}

/** By the domain's rules, which the API checks too. */
export function useVenueAccess(venue: Pick<Venue, 'id' | 'claim' | 'addedBy'>): VenueAccess {
  const viewer = useViewer()
  const memberships = useMembershipsOf(viewer.playerId, useOwnSubjects())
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
