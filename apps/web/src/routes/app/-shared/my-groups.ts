import { type Group, type GroupId, type PlayerId, type Session } from '@repo/domain'
import { useMemo } from 'react'
import { now, useAllSessions, useGroups, useMembershipsOf } from '@/lib/data'

type Role = ReturnType<typeof useMembershipsOf>[number]['role']

export type MyGroup = { group: Group; role: Role }

/** A little after kick-off it is still "now": someone checking on the way in still finds it. */
export const grace = 3 * 60 * 60 * 1000

/** The groups one person is in, each with their role there, in the order they joined. */
export function useMyGroups(playerId: PlayerId): MyGroup[] {
  const memberships = useMembershipsOf(playerId)
  const groups = useGroups()
  return useMemo(() => {
    const byId = new Map(groups.map((group) => [group.id, group]))
    return [...memberships]
      .sort((a, b) => a.joinedAt.localeCompare(b.joinedAt))
      .flatMap((membership) => {
        const group = byId.get(membership.groupId)
        return group ? [{ group, role: membership.role }] : []
      })
  }, [memberships, groups])
}

/** Each group's next pelada: the earliest one still to play or being played. */
export function useNextSessions(): Map<GroupId, Session> {
  const sessions = useAllSessions()
  return useMemo(() => {
    const from = new Date(Date.parse(now()) - grace).toISOString()
    const next = new Map<GroupId, Session>()
    for (const session of sessions) {
      if (session.status !== 'scheduled' && session.status !== 'live') continue
      if (session.startsAt < from) continue
      const known = next.get(session.groupId)
      if (known === undefined || session.startsAt < known.startsAt) {
        next.set(session.groupId, session)
      }
    }
    return next
  }, [sessions])
}
