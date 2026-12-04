import { SessionId, type GroupId, type PlayerId } from '@repo/domain'
import { useRouterState } from '@tanstack/react-router'
import { useMemo } from 'react'
import { useAttendances, useBonds, useSession, type GroupInsights } from '@/lib/data'
import { TieEditor } from '../affinity/tie-editor'

/** The pelada on screen, when the player is looked at from one: its players come first. */
function useSessionOnScreen(): SessionId | undefined {
  const raw = useRouterState({
    select: (state) => {
      const params: Record<string, unknown> = state.matches.at(-1)?.params ?? {}
      return params.sessionId
    },
  })
  const parsed = SessionId.safeParse(raw)
  return parsed.success ? parsed.data : undefined
}

/**
 * Who the player should play with or apart from, for organizers. Opened from
 * a pelada (its pages, or the panel beside them), that pelada's players come
 * first and the rest of the group stays a scroll or a search away.
 */
export function AffinityTab({
  groupId,
  playerId,
  insights,
  editable,
}: {
  groupId: GroupId
  playerId: PlayerId
  insights: GroupInsights
  editable: boolean
}) {
  const sessionId = useSessionOnScreen()
  return sessionId === undefined ? (
    <Editor groupId={groupId} playerId={playerId} insights={insights} editable={editable} />
  ) : (
    <InSession
      sessionId={sessionId}
      groupId={groupId}
      playerId={playerId}
      insights={insights}
      editable={editable}
    />
  )
}

function InSession({
  sessionId,
  ...props
}: {
  sessionId: SessionId
  groupId: GroupId
  playerId: PlayerId
  insights: GroupInsights
  editable: boolean
}) {
  const session = useSession(sessionId)
  const attendances = useAttendances(sessionId)
  const first = useMemo(
    () =>
      attendances
        .filter((attendance) => attendance.answer === 'in' && attendance.present !== false)
        .map((attendance) => attendance.playerId),
    [attendances],
  )
  /* A pelada of another group says nothing about this one. */
  return <Editor {...props} first={session?.groupId === props.groupId ? first : undefined} />
}

function Editor({
  groupId,
  playerId,
  insights,
  editable,
  first,
}: {
  groupId: GroupId
  playerId: PlayerId
  insights: GroupInsights
  editable: boolean
  first?: readonly PlayerId[] | undefined
}) {
  const bonds = useBonds(groupId, insights, true)
  return (
    /* Keyed by the person: the order is fixed while their tab is open. */
    <TieEditor
      key={playerId}
      groupId={groupId}
      playerId={playerId}
      bonds={bonds}
      editable={editable}
      first={first}
    />
  )
}
