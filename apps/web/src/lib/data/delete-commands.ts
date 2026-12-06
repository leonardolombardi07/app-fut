import { CompetitionId, GroupId, InviteId, SessionId, VenueId } from '@repo/domain'
import { send } from './send'

/*
 * Deleting (architecture.md section 8, "Deleting"). Every deletion is a
 * tombstone on the server: nothing is erased. All are confirmed first, never
 * optimistic, and asked about on screen before they are sent, so none offers
 * to be taken back. A match is deleted by `discardMatch`, a member by
 * `removeMember`.
 */

export function deleteSession(input: { sessionId: string }): Promise<boolean> {
  return send('deleteSession', { sessionId: SessionId.parse(input.sessionId) })
}

export function deleteCompetition(input: { competitionId: string }): Promise<boolean> {
  return send('deleteCompetition', { competitionId: CompetitionId.parse(input.competitionId) })
}

export function deleteGroup(input: { groupId: string }): Promise<boolean> {
  return send('deleteGroup', { groupId: GroupId.parse(input.groupId) })
}

export function deleteVenue(input: { venueId: string }): Promise<boolean> {
  return send('deleteVenue', { venueId: VenueId.parse(input.venueId) })
}

/** The link is in other people's hands, and someone may already have been turned away. */
export function revokeInvite(input: { inviteId: string }): Promise<boolean> {
  return send('revokeInvite', { inviteId: InviteId.parse(input.inviteId) })
}
