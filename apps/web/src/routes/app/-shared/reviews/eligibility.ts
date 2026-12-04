import {
  presentBySession,
  reviewRefusal,
  sessionsTogether,
  type GroupId,
  type PlayerId,
  type ReviewRefusal,
  type Session,
  type Standing,
} from '@repo/domain'
import { useMemo } from 'react'
import { type GroupInsights, useMemberships, usePlayers, useViewer } from '@/lib/data'

/**
 * Whether the viewer may review someone, by the rule the API enforces
 * (`reviewRefusal`), read from the group's finished history the screen has
 * already derived. `null` when they may.
 */
export function useReviewRefusal(
  groupId: GroupId,
  insights: GroupInsights,
): (playerId: PlayerId, session?: Session) => ReviewRefusal | null {
  const viewer = useViewer()
  const players = usePlayers()
  const memberships = useMemberships(groupId)
  const { history } = insights
  const present = useMemo(
    () =>
      presentBySession({
        attendances: history.attendances,
        matches: history.matches,
        eventsByMatch: history.eventsByMatch,
      }),
    [history],
  )
  return useMemo(() => {
    const standings = new Map<PlayerId, Standing>(
      memberships.map((row) => [row.playerId, row.role]),
    )
    return function refusal(playerId: PlayerId, session?: Session) {
      const there = session === undefined ? undefined : present.get(session.id)
      return reviewRefusal({
        reviewer: { id: viewer.playerId, standing: standings.get(viewer.playerId) ?? 'outsider' },
        player: {
          id: playerId,
          standing: standings.get(playerId) ?? 'outsider',
          ageBand: players.get(playerId)?.ageBand ?? 'adult',
        },
        sharedSessions: sessionsTogether(present, viewer.playerId, playerId),
        ...(session === undefined
          ? {}
          : {
              session: {
                finished: session.status === 'finished',
                reviewerThere: there?.has(viewer.playerId) ?? false,
                playerThere: there?.has(playerId) ?? false,
              },
            }),
      })
    }
  }, [memberships, players, present, viewer.playerId])
}
