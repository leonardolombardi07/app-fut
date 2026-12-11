import { type Session } from '@repo/domain'
import { useAttendances, useKeeperHire, useStanding, useViewer } from '@/lib/data'

/**
 * - `participant`: hired from outside the group to play this session, through
 *   a call: the day's overview, matches, teams, numbers and resenha (its polls,
 *   where they vote), as the read rules open them (rule 2); never its money or
 *   media, nor the group's ratings, attributes or history.
 * - `keeper`: a participant hired as goalkeeper, where the group opens the day
 *   to its hired keepers (`KeeperView`): the same, with their job inside it.
 * - `hired`: the goalkeeper hired from outside, when the group does not: their
 *   job alone, on the keeper page; no other area of the day is found.
 * - `visitor`: the overview and a finished day's resenha.
 */
export type SessionAccess = 'member' | 'keeper' | 'hired' | 'participant' | 'visitor'

export function useSessionAccess(session: Session): SessionAccess {
  const viewer = useViewer()
  /* The pelada's own group decides, whatever group the viewer has picked. */
  const playerId = viewer.playerInGroup(session.groupId)
  const { standing } = useStanding(session.groupId, playerId)
  const attendances = useAttendances(session.id)
  const hire = useKeeperHire(session.id, standing === 'outsider')
  if (standing !== 'outsider') return 'member'
  if (hire !== 'none') return hire === 'day' ? 'keeper' : 'hired'
  return attendances.some((row) => row.playerId === playerId && row.answer === 'in')
    ? 'participant'
    : 'visitor'
}
