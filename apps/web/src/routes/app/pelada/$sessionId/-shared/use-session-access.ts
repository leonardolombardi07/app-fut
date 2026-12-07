import { type Session } from '@repo/domain'
import { useAttendances, useStanding, useViewer } from '@/lib/data'

/**
 * How much of a session someone sees.
 *
 * - `member`: everything the group sees.
 * - `participant`: from outside the group but playing this session. They see
 *   its matches and teams, never the group's ratings, attributes or history.
 * - `visitor`: the overview, which is what an open call shows, and a
 *   finished day's resenha.
 */
export type SessionAccess = 'member' | 'participant' | 'visitor'

export function useSessionAccess(session: Session): SessionAccess {
  const viewer = useViewer()
  const { standing } = useStanding(session.groupId, viewer.playerId)
  const attendances = useAttendances(session.id)
  if (standing !== 'outsider') return 'member'
  return attendances.some((row) => row.playerId === viewer.playerId && row.answer === 'in')
    ? 'participant'
    : 'visitor'
}
