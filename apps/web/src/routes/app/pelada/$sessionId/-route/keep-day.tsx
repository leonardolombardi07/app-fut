import { shownPhoto, type GroupId, type SessionId } from '@repo/domain'
import { CatchBoundary } from '@tanstack/react-router'
import { Suspense, useEffect, useMemo, useState } from 'react'
import {
  coreSubject,
  daySubject,
  photoUrl,
  useMemberships,
  usePlayers,
  useSession,
  useSubjectOpen,
  useToday,
  useViewer,
} from '@/lib/data'
import { isLoadFailure } from '@/lib/load-failure'
import { heldDays, holdDay, releaseDay } from '@/lib/offline/held-days'
import { reportCaught } from '@/lib/telemetry'

/**
 * Opening a day holds it on this device until it is finished
 * (docs/design/offline-day.md, section 5): its screens' code and the faces of
 * its group's players are kept, so the day also opens with no connection.
 * Anyone of the group may be put in a team, so the faces are the group's.
 *
 * It stands beside the screens and is never in their way: it shows nothing,
 * waits for its own reads, and a read of its own that fails is its own
 * (seen 2026-12-13: a player hired from outside is never sent the group's
 * players, and with no connection that read failed and took his day down).
 */
export function KeepDay({ sessionId }: Readonly<{ sessionId: SessionId }>) {
  return (
    <CatchBoundary getResetKey={() => sessionId} errorComponent={Nothing} onCatch={tell}>
      <Suspense fallback={null}>
        <Kept sessionId={sessionId} />
      </Suspense>
    </CatchBoundary>
  )
}

function Nothing() {
  return null
}

/** A read the device could not make is no fault to report; anything else is. */
function tell(error: unknown): void {
  if (isLoadFailure(error)) return
  if (error instanceof Error && error.name === 'SubjectLoadFailed') return
  reportCaught(error)
}

function Kept({ sessionId }: Readonly<{ sessionId: SessionId }>) {
  const account = useViewer().accountId
  const session = useSession(sessionId)
  /*
   * The day's row may be here without the day being theirs to open (sent
   * beside their own career after they left the group): only a day the server
   * opens to this reader is held.
   */
  const open = useSubjectOpen(daySubject(sessionId))
  const [faces, setFaces] = useState<readonly string[]>()
  const groupId = session?.groupId
  const status = session?.status
  /* The day is held by what the day itself says: the faces come when, and if, they can. */
  useEffect(() => {
    if (!open || groupId === undefined || status === undefined) return
    if (status === 'finished' || status === 'cancelled') releaseDay(account, sessionId)
    else {
      /* Until the faces are read again, the ones held stand: with no connection they could not be fetched back. */
      const held = heldDays(account).find((day) => day.sessionId === sessionId)
      holdDay(account, {
        sessionId,
        groupId,
        live: status === 'live',
        faces: [...(faces ?? held?.faces ?? [])],
      })
    }
  }, [account, sessionId, open, groupId, status, faces])
  if (!open || groupId === undefined) return null
  return (
    <CatchBoundary getResetKey={() => groupId} errorComponent={Nothing} onCatch={tell}>
      <Suspense fallback={null}>
        <Faces groupId={groupId} onFaces={setFaces} />
      </Suspense>
    </CatchBoundary>
  )
}

/**
 * The faces of the group's players, for whoever is sent them: a reader the
 * group's core is not for (hired for the day) has none, and the day is held
 * all the same.
 */
function Faces({
  groupId,
  onFaces,
}: Readonly<{ groupId: GroupId; onFaces: (faces: readonly string[]) => void }>) {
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
    onFaces(faces)
  }, [faces, onFaces])
  return null
}
