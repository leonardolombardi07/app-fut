import { CompetitionId, GroupId, InviteId, SessionId, VenueId } from '@repo/domain'
import { send } from './send'

/*
 * Deleting (architecture.md 8 "Deleting"): asked about on screen first, so
 * none here offers to be taken back. A match is discarded by `discardMatch`
 * (a championship game comes back by `restoreGame`), a member removed by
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
