import {
  type MembershipId,
  PlayerId,
  accountFactsOf,
  type AccountFacts,
  type ArchivedMembership,
  type GroupId,
  type Instant,
  type Membership,
  type Person,
  type PersonId,
  type Player,
  type PlayerStanding,
  type ResourceName,
  type Row,
} from '@repo/domain'
import { type Db } from './db'
import { departuresOf, membershipsOf, type Actor } from './standing'

/*
 * Person and Player, P2 (docs/design/person-player.md): how the rows are
 * written from this release on, and how a Player is shown.
 *
 * A Player of P2's shape says its group and holds its standing and the
 * group's view; a member who came before this release may still be a
 * membership row (written by P1 in the window before the row upgrade ran,
 * or after a rollback). Every write goes to where the thing lives: a
 * membership row stays a row, a Player's standing stays on the Player. The
 * second fold of P3 takes the rows that are left.
 */

/** The traits of who someone is: the Person's while linked; an unlinked Player's own record. */
export const identityTraits = [
  'firstName',
  'lastName',
  'photo',
  'birthDate',
  'adultFrom',
  'ageBand',
  'country',
  'heightCm',
  'weightKg',
  'club',
  'contact',
] as const satisfies readonly (keyof Player & keyof Person)[]

/**
 * The traits of how someone plays and what a group calls them: the Person's
 * value is the default, a linked Player's own value overrides it inside its
 * group (design section 2.4).
 */
export const playingTraits = [
  'nickname',
  'position',
  'otherPositions',
  'foot',
  'weakFoot',
  'skillMoves',
] as const satisfies readonly (keyof Player & keyof Person)[]

/** What a Person holds of who someone is and how they play: what the row upgrade moves, and a link may offer. */
export type PersonTrait = (typeof identityTraits)[number] | (typeof playingTraits)[number]

/**
 * Whether a Player and a Person share an id: an account holder's Player that
 * kept today's id (design section 6.2). The brands differ; the values may not.
 */
export function sameId(a: string, b: string | undefined): boolean {
  return a === b
}

/** A row without some of its optional fields: what clearing them stores. */
export function without<Row extends object, Key extends keyof Row>(
  row: Row,
  keys: readonly Key[],
): Omit<Row, Key> {
  const dropped = new Set<PropertyKey>(keys)
  return Object.fromEntries(Object.entries(row).filter(([key]) => !dropped.has(key))) as Omit<
    Row,
    Key
  >
}

/** The Person an actor is, when the store holds one. */
export function personOf(db: Db, actor: Actor | undefined): Person | undefined {
  return actor === undefined ? undefined : db.get('people', actor)
}

/** The Person a Player is linked to, while linked. */
export function linkedPerson(db: Db, player: Player): Person | undefined {
  return player.personId === undefined ? undefined : db.get('people', player.personId)
}

/**
 * The actor's own Player in a group, if they have one: their linked Player
 * there, else (today's shape) their own row when it belongs to that group or
 * to none and a membership, removal or day there names it.
 */
export function ownPlayerIn(db: Db, groupId: GroupId, actor: Actor): Player | undefined {
  const linked = db.rows('players').find((row) => row.personId === actor && row.groupId === groupId)
  if (linked !== undefined) return linked
  const own = db.get('players', actor)
  if (own === undefined || own.personId !== undefined) return undefined
  return own.groupId === groupId ? own : undefined
}

/** A membership by its id: the member Player that holds it. */
export function membershipById(db: Db, id: string): Membership | undefined {
  return membershipsOf(db).find((row) => row.id === id)
}

/** A membership by its id or its Player's id (P2's commands name the Player). */
export function membershipOf(db: Db, id: string): Membership | undefined {
  return membershipById(db, id) ?? membershipsOf(db).find((row) => row.playerId === id)
}

/** A removed membership by its id or its Player's id: the Player that left. */
export function departureOf(db: Db, id: string): ArchivedMembership | undefined {
  const player = db.get('players', id) ?? db.rows('players').find((row) => row.membershipId === id)
  if (player === undefined || player.standing?.kind !== 'left') return undefined
  return departuresOf(db, player.id).find((row) => row.playerId === player.id)
}

function memberStanding(membership: Membership): PlayerStanding {
  return {
    kind: 'member',
    role: membership.role,
    billing: membership.billing,
    ...(membership.invitedBy === undefined ? {} : { invitedBy: membership.invitedBy }),
    joinedAt: membership.joinedAt,
  }
}

/**
 * The Player that holds this membership. Every membership a handler names is
 * read from one (`membershipsOf`), so none is missing but by a mistake.
 */
function holder(db: Db, membership: Pick<Membership, 'groupId' | 'playerId'>): Player {
  const player = db.get('players', membership.playerId)
  if (player?.groupId !== membership.groupId) {
    throw new Error(`No Player of group ${membership.groupId} is ${membership.playerId}`)
  }
  return player
}

/** A Player with its group's view replaced: absent playstyles are none. */
function withView(player: Player, membership: Membership): Player {
  return {
    ...without(player, ['playstyles']),
    attributes: membership.attributes,
    ...(membership.playstyles === undefined ? {} : { playstyles: membership.playstyles }),
  }
}

/** Write a membership where it lives: the standing and view of the Player that holds it. */
export function putMembership(db: Db, membership: Membership): void {
  const player = holder(db, membership)
  db.put('players', {
    ...withView(player, membership),
    standing: memberStanding(membership),
    membershipId: player.membershipId ?? membership.id,
  })
}

/** End a membership on a day: the Player's standing becomes `left`. */
export function endMembership(db: Db, membership: Membership, leftAt: Instant): void {
  const player = holder(db, membership)
  db.put('players', {
    ...player,
    standing: { ...memberStanding(membership), kind: 'left', leftAt } as PlayerStanding,
  })
}

/** Put a removal back exactly as it was: the Player that left is a member again. */
export function restoreDeparture(db: Db, departure: ArchivedMembership): void {
  const membership = without(departure, ['leftAt'])
  const player = holder(db, departure)
  db.put('players', { ...withView(player, membership), standing: memberStanding(membership) })
}

/** The id a group's own new Player takes when a command names only a membership (P1's web app). */
export function playerIdFor(membershipId: MembershipId, playerId: PlayerId | undefined): PlayerId {
  return playerId ?? PlayerId.parse(membershipId)
}

/**
 * A new member Player of a group, linked to a Person or not: what every way
 * into a group makes from P2 on. Its recorded name is the Person's as it is
 * now (design section 2.4: a Player always holds a name of its own).
 */
export function newMemberPlayer(input: {
  id: PlayerId
  groupId: GroupId
  membership: Membership
  person?: Person
  record?: Partial<Player>
  at: Instant
}): Player {
  const { id, groupId, membership, person, record, at } = input
  const named =
    person === undefined ? record : { firstName: person.firstName, lastName: person.lastName }
  return {
    ...(person === undefined ? record : {}),
    ...named,
    firstName: named?.firstName ?? '?',
    ...(named?.lastName === undefined ? {} : { lastName: named.lastName }),
    id,
    groupId,
    ageBand: person?.ageBand === 'teen' ? 'teen' : (record?.ageBand ?? 'adult'),
    ...(person === undefined ? {} : { personId: person.id, linkedAt: at }),
    membershipId: membership.id,
    standing: memberStanding(membership),
    attributes: membership.attributes,
    ...(membership.playstyles === undefined ? {} : { playstyles: membership.playstyles }),
  }
}

/**
 * A Player as every reader shows it (design section 2.4, "the shown value"):
 * a linked Player shows its Person's names and who they are, and its own
 * playing values over the Person's defaults; an unlinked Player is its own
 * record. The account is the Person's. The code shows only on the Player
 * whose id is the Person's (P1's web app reads its own code there).
 */
export function shownPlayer(player: Player, person: Person | undefined): Player {
  if (person === undefined) return player
  const shown: Record<string, unknown> = { ...player }
  for (const trait of identityTraits) {
    const value = person[trait]
    if (value === undefined) Reflect.deleteProperty(shown, trait)
    else shown[trait] = value
  }
  for (const trait of playingTraits) {
    if (player[trait] === undefined && person[trait] !== undefined) shown[trait] = person[trait]
  }
  if (sameId(player.id, person.id) && person.code !== undefined) shown.code = person.code
  else Reflect.deleteProperty(shown, 'code')
  return shown as Player
}

/**
 * The store as readers see it: every Player shown (`shownPlayer`). Named
 * queries and lists read through it; commands read the rows as they are.
 */
export function shownView(db: Db): Db {
  function shown(player: Player): Player {
    return shownPlayer(player, linkedPerson(db, player))
  }
  function rows<Name extends ResourceName>(name: Name): Row<Name>[] {
    const all = db.rows(name)
    if (name !== 'players') return all
    return (all as Player[]).map(shown) as Row<Name>[]
  }
  function get<Name extends ResourceName>(name: Name, key: string): Row<Name> | undefined {
    const row = db.get(name, key)
    if (name !== 'players' || row === undefined) return row
    return shown(row as Player) as Row<Name>
  }
  /* A proxy, not a spread: the API's store is a class whose methods live on its prototype. */
  return new Proxy(db, {
    get(target, property) {
      if (property === 'rows') return rows
      if (property === 'get') return get
      const value: unknown = Reflect.get(target, property, target)
      return typeof value === 'function' ? (value.bind(target) as unknown) : value
    },
  })
}

/** The Players linked to a Person, in any standing. */
/** The Person an account holder's Player starts: who they are, how they play, their code. Unverified. */
export function personFrom(player: Player): Person {
  const traits = Object.fromEntries(
    [...identityTraits, ...playingTraits, 'code' as const].flatMap((trait) =>
      player[trait] === undefined ? [] : [[trait, player[trait]]],
    ),
  )
  return {
    ...traits,
    id: player.id,
    firstName: player.firstName,
    ageBand: player.ageBand,
    identityVerified: false,
  } as unknown as Person
}

/** The record a group keeps of a linked Player: its names, as recorded when it was made. */
export function recordOfLinked(player: Player): Pick<Player, 'firstName' | 'lastName' | 'ageBand'> {
  return {
    firstName: player.firstName,
    ...(player.lastName === undefined ? {} : { lastName: player.lastName }),
    ageBand: player.ageBand === 'withheld' ? 'adult' : player.ageBand,
  }
}

export function linkedPlayers(db: Db, personId: PersonId | string): Player[] {
  return db.rows('players').filter((row) => row.personId === personId)
}

/** A Person read as a Player row of today, for the rules written over those (`joinWayOf`, `reachOf`, the network card). */
export function personAsPlayer(person: Person): Player {
  return {
    ...without(person, ['identityVerified']),
    id: PlayerId.parse(person.id),
    /* Read as the Person's own Player: someone stands behind it. */
    personId: person.id,
  }
}

/**
 * Who the network knows by an id (design Appendix B: a call's applicant and a
 * posted availability name a Person). A Person is read as a Player, and their
 * history is that of every Player linked to them, in any group; an account
 * holder has a Person from P2, and from P3b may have no Player at all. An id
 * that is only a Player (a group's own record) is that Player alone.
 */
export function networkSubjectOf(
  db: Db,
  id: string,
): { player: Player; ids: ReadonlySet<string>; account: AccountFacts } | undefined {
  const person = db.get('people', id)
  if (person === undefined) {
    const player = db.get('players', id)
    if (player === undefined) return undefined
    const linked = player.personId === undefined ? undefined : db.get('people', player.personId)
    return { player, ids: new Set([player.id]), account: accountFactsOf(linked) }
  }
  const ids = new Set<string>([person.id])
  for (const row of db.rows('players')) if (row.personId === person.id) ids.add(row.id)
  return { player: personAsPlayer(person), ids, account: accountFactsOf(person) }
}
