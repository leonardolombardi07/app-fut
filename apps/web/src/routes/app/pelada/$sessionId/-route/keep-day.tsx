import { shownPhoto, type SessionId } from '@repo/domain'
import { useEffect, useMemo } from 'react'
import {
  coreSubject,
  photoUrl,
  useMemberships,
  usePlayers,
  useSession,
  useToday,
  useViewer,
} from '@/lib/data'
import { holdDay, releaseDay } from '@/lib/offline/held-days'

/**
 * Opening a day holds it on this device until it is finished
 * (docs/design/offline-day.md, section 5): its screens' code and the faces of
 * its group's players are kept, so the day also opens with no connection.
 * Anyone of the group may be put in a team, so the faces are the group's.
 */
export function KeepDay({ sessionId }: Readonly<{ sessionId: SessionId }>) {
  const session = useSession(sessionId)
  if (session === undefined) return null
  return (
<Held sessionId={sessionId} groupId={session.groupId} status={session.status} />
  )
}

function Held({
  sessionId,
  groupId,
  status,
}: Readonly<{
  sessionId: SessionId
  groupId: NonNullable<ReturnType<typeof useSession>>['groupId']
  status: NonNullable<ReturnType<typeof useSession>>['status']
}>) {
  const account = useViewer().accountId
  const memberships = useMemberships(groupId)
  const players = usePlayers([coreSubject(groupId)])
  const today = useToday()
  /* The pictures the app would show: never a minor's (`shownPhoto`). */
  const faces = useMemo(
    () =>
      memberships.flatMap((membership) => {
        const player = players.get(membership.playerId)
        const photo = player === undefined ? undefined : shownPhoto(player, today)
        return photo === undefined ? [] : [photoUrl(photo)]
      }),
    [memberships, players, today],
  )
  useEffect(() => {
    if (status === 'finished' || status === 'cancelled') releaseDay(account, sessionId)
    else holdDay(account, { sessionId, groupId, live: status === 'live', faces })
  }, [account, sessionId, groupId, status, faces])
  return null
}
