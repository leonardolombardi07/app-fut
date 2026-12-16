import {
  Membership,
  Photo,
  Player,
  PersonId,
  PlayerId,
  type Person,
  type PlayerStanding,
} from '@repo/domain'
import { type z } from 'zod'
import { personFrom, recordOfLinked } from '@repo/rules/person-player'

/*
 * The people of a seed, written as they are stored since Person and Player
 * (docs/design/person-player.md, section 6.3): a Person for each account and
 * a Player of each group someone is in, its standing on it. No membership
 * row and no fold: a seed says who is in which group, and this writes the
 * Players that say it.
 */

/** Someone as a seed writes them down: who they are, and whether an account stands behind them. */
export type SeedSomeone = {
  record: z.input<typeof Player>
  account: 'guest' | 'claimed' | 'verified'
}

/** The id of an account holder's Player in a group other than their first. */
function otherGroupPlayerId(playerId: string, groupId: string): PlayerId {
  return PlayerId.parse(`${playerId}~${groupId}`)
}

function standingOf(membership: Membership): PlayerStanding {
  return {
    kind: 'member',
    role: membership.role,
    billing: membership.billing,
    ...(membership.invitedBy === undefined ? {} : { invitedBy: membership.invitedBy }),
    joinedAt: membership.joinedAt,
  }
}

/** The group's own fields of a member Player. */
function inGroup(base: Player, membership: Membership): Player {
  return {
    ...base,
    groupId: membership.groupId,
    standing: standingOf(membership),
    membershipId: membership.id,
    attributes: membership.attributes,
    ...(membership.playstyles === undefined ? {} : { playstyles: membership.playstyles }),
  }
}

/**
 * Who is in which group, written as Players and People. Someone with an
 * account keeps their id in the group they joined first (the earliest
 * `joinedAt`, then the group id) and is `<id>~<group>` in each other, each
 * Player linked to their Person, which keeps who they are and how they play;
 * an account in no group is a Person only. A guest is one group's record,
 * so a guest in two groups is a mistake in the seed. A face of someone with
 * an account names their Person too.
 */
export function seedPeople(input: {
  someone: readonly SeedSomeone[]
  memberships: readonly z.input<typeof Membership>[]
  photos: readonly z.input<typeof Photo>[]
}): { players: Player[]; people: Person[]; photos: Photo[] } {
  const memberships = input.memberships.map((row) => Membership.parse(row))
  const byPlayer = new Map<string, Membership[]>()
  for (const membership of memberships) {
    const list = byPlayer.get(membership.playerId) ?? []
    list.push(membership)
    byPlayer.set(membership.playerId, list)
  }
  const players: Player[] = []
  const others: Player[] = []
  const people: Person[] = []
  for (const { record, account } of input.someone) {
    const player = Player.parse(record)
    const groups = [...(byPlayer.get(player.id) ?? [])].sort(
      (a, b) => a.joinedAt.localeCompare(b.joinedAt) || a.groupId.localeCompare(b.groupId),
    )
    if (account === 'guest') {
      const [only, ...more] = groups
      if (only === undefined || more.length > 0) {
        throw new Error(`The seed's guest ${player.id} must be in exactly one group`)
      }
      players.push(inGroup(player, only))
      continue
    }
    const person = { ...personFrom(player), identityVerified: account === 'verified' }
    people.push(person)
    const linked: Player = { id: player.id, ...recordOfLinked(player), personId: person.id }
    groups.forEach((membership, index) => {
      const id = index === 0 ? player.id : otherGroupPlayerId(player.id, membership.groupId)
      ;(index === 0 ? players : others).push(inGroup({ ...linked, id }, membership))
    })
  }
  const accounts = new Set<string>(people.map((person) => person.id))
  const photos = input.photos.map((row) => {
    const photo = Photo.parse(row)
    return photo.personId === undefined && accounts.has(photo.playerId)
      ? { ...photo, personId: PersonId.parse(photo.playerId) }
      : photo
  })
  return { players: [...players, ...others], people, photos }
}
