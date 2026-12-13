import { type Club, type GroupId, type Venue } from '@repo/domain'
import { useMemo } from 'react'
import { useMembershipsOf, useOwnSubjects, useVenuePage, useViewer } from '@/lib/data'

/** Computed once per screen and passed down. */
export type VenueAccess = {
  /** Its club's managers once claimed, else who added it and the admins of the groups that play there. */
  editable: boolean
  /** Answers bookings and holds courts for the venue itself. */
  manages: boolean
  /** The club that runs it, once claimed. */
  club: Club | undefined
  /** The groups the viewer may book for. */
  adminOf: readonly GroupId[]
}

/** By the domain's rules, answered by the API that checks them (`venuePage`). */
export function useVenueAccess(venue: Pick<Venue, 'id'>): VenueAccess {
  const viewer = useViewer()
  const memberships = useMembershipsOf(viewer.playerId, useOwnSubjects())
  const { editable, manages, club } = useVenuePage(venue.id)
  return useMemo(
    () => ({
      editable,
      manages,
      club: club ?? undefined,
      adminOf: memberships.flatMap((membership) =>
        membership.role === 'admin' ? [membership.groupId] : [],
      ),
    }),
    [editable, manages, club, memberships],
  )
}
