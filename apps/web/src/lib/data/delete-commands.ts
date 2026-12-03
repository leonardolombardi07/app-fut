import { CompetitionId, GroupId, InviteId, SessionId, VenueId } from '@repo/domain'
import { collections } from './collections'
import { remember } from './history'
import { currentPlayerId } from './persona'
import { send } from './send'

/*
 * Deleting (architecture.md section 8, "Deleting"). Every deletion is a
 * tombstone on the server: nothing is erased, so undo is the restore command.
 * All are confirmed first, never optimistic, and asked about on screen before
 * they are sent. A match is deleted by `discardMatch`, a member by `removeMember`.
 */

/**
 * Undoable, unless it was still to be played and someone else had answered:
 * they are told it is off, as when it is cancelled.
 */
export async function deleteSession(input: { sessionId: string }): Promise<boolean> {
  const sessionId = SessionId.parse(input.sessionId)
  const session = collections().sessions.get(sessionId)
  const me = currentPlayerId()
  const othersAnswered = collections().attendances.toArray.some(
    (row) => row.sessionId === sessionId && row.playerId !== me,
  )
  if (!(await send('deleteSession', { sessionId }))) return false
  if (session?.status === 'scheduled' && othersAnswered) return true
  remember({
    label: { id: 'change.sessionDeleted' },
    announce: true,
    undo: () => send('restoreSession', { sessionId }),
    redo: () => send('deleteSession', { sessionId }),
  })
  return true
}

export async function deleteCompetition(input: { competitionId: string }): Promise<boolean> {
  const competitionId = CompetitionId.parse(input.competitionId)
  if (!(await send('deleteCompetition', { competitionId }))) return false
  remember({
    label: { id: 'change.competitionDeleted' },
    announce: true,
    undo: () => send('restoreCompetition', { competitionId }),
    redo: () => send('deleteCompetition', { competitionId }),
  })
  return true
}

export async function deleteGroup(input: { groupId: string }): Promise<boolean> {
  const groupId = GroupId.parse(input.groupId)
  if (!(await send('deleteGroup', { groupId }))) return false
  remember({
    label: { id: 'change.groupDeleted' },
    announce: true,
    undo: () => send('restoreGroup', { groupId }),
    redo: () => send('deleteGroup', { groupId }),
  })
  return true
}

export async function deleteVenue(input: { venueId: string }): Promise<boolean> {
  const venueId = VenueId.parse(input.venueId)
  if (!(await send('deleteVenue', { venueId }))) return false
  remember({
    label: { id: 'change.venueDeleted' },
    announce: true,
    undo: () => send('restoreVenue', { venueId }),
    redo: () => send('deleteVenue', { venueId }),
  })
  return true
}

/** Not undoable: the link is in other people's hands, and someone may already have been turned away. */
export function revokeInvite(input: { inviteId: string }): Promise<boolean> {
  return send('revokeInvite', { inviteId: InviteId.parse(input.inviteId) })
}
