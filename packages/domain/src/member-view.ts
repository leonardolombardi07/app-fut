import { MembershipId } from './ids'
import { type Membership } from './group'
import { type Player } from './player'

/**
 * A member Player seen as a membership: its group, role, billing and the
 * group's view of them (docs/design/person-player.md, section 2.2). A
 * projection, never stored: from P2 a Player's standing is where membership
 * lives, and the web app reads memberships through this (P3).
 *
 * A Player made in P2 absorbed no membership, so its own id stands for one.
 */
export function membershipOfPlayer(player: Player): Membership | undefined {
  const standing = player.standing
  if (standing?.kind !== 'member' || player.groupId === undefined) return undefined
  return {
    id: player.membershipId ?? MembershipId.parse(player.id),
    groupId: player.groupId,
    playerId: player.id,
    role: standing.role,
    billing: standing.billing,
    attributes: player.attributes ?? {},
    ...(player.playstyles === undefined ? {} : { playstyles: player.playstyles }),
    ...(standing.invitedBy === undefined ? {} : { invitedBy: standing.invitedBy }),
    joinedAt: standing.joinedAt,
  }
}
