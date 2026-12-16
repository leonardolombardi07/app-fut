import { heldCalls } from './call-applications'
import {
  MembershipId,
  membershipOfPlayer,
  PlayerId,
  hiredDays,
  readerFrom,
  type ArchivedMembership,
  type GroupId,
  type GroupInvitation,
  type Membership,
  type PersonId,
  type Reader,
  type ResourceName,
  type Row,
  type Standing,
} from '@repo/domain'
import { type Db } from './db'
import { visibleRows } from './deletions'
import { shownView } from './person-player'

/*
 * Who is acting, and how they stand in a group: the one place every command
 * handler (`backend.ts`), every named query (`queries.ts`), the API's read
 * scoping (`scope.ts`) and its account flows decide it.
 *
 * Person and Player (docs/design/person-player.md): the actor is a Person,
 * acting in a group through their Player there, whose standing (and the
 * group's view) sits on the Player. The membership rows and their archive
 * are gone from the store since P3d: a membership is a member Player's
 * standing (`membershipOfPlayer`). Nothing here writes.
 */

/** Who acts: a Person once their account is one (P2), else today's player. */
export type Actor = PlayerId | PersonId

/**
 * The actor a request names, if it names someone the store knows: a Person,
 * or a player (today's accounts, and a P2 account whose Person this store
 * does not hold yet). Anyone else is nobody.
 */
export function actorFrom(db: Db, actorId: string | null | undefined): Actor | undefined {
  if (actorId === null || actorId === undefined) return undefined
  return db.get('people', actorId)?.id ?? db.get('players', actorId)?.id
}

/**
 * The actor where a row outside any group names them (a venue's maker, an
 * availability, a call's applicant): their Person, in fields typed as player
 * ids until P2 re-types them. The same value for every account of today.
 */
export function namedOutside(actor: Actor): PlayerId {
  return PlayerId.parse(actor)
}

/** The Player that is the actor in a group: their linked Player there, else their own id. */
export function playerIn(db: Db, groupId: GroupId, actor: Actor): PlayerId {
  const linked = db.rows('players').find((row) => row.personId === actor && row.groupId === groupId)
  return linked?.id ?? namedOutside(actor)
}

/** Every Player that is the actor: their own id, and each Player linked to them. */
export function playersOf(db: Db, actor: Actor): Set<PlayerId> {
  const mine = new Set<PlayerId>([namedOutside(actor)])
  for (const row of db.rows('players')) if (row.personId === actor) mine.add(row.id)
  return mine
}

/** Whether a Player (a row's party, author, subject) is the actor. */
export function isActor(db: Db, actor: Actor | undefined, playerId: string | undefined): boolean {
  if (actor === undefined || playerId === undefined) return false
  if (playerId === actor) return true
  return db.get('players', playerId)?.personId === actor
}

/**
 * Every membership: each member Player's standing and the group's view of it
 * (`membershipOfPlayer`). Deleted groups' too.
 */
export function membershipsOf(db: Db): Membership[] {
  return db.rows('players').flatMap((player) => membershipOfPlayer(player) ?? [])
}

/**
 * Whether a membership puts someone in charge of its group: an organizer's,
 * unless their Player is held for their erasure (C27.14). A person on their
 * way out counts for no group, so nobody else may leave it to them alone, and
 * day 8 never leaves a group with no organizer that nobody chose.
 */
export function inCharge(db: Db, membership: Membership): boolean {
  return (
    membership.role === 'admin' && db.get('players', membership.playerId)?.erasureHold === undefined
  )
}

/** `membershipsOf` without the deleted groups': their Players are hidden with them. */
export function visibleMembershipsOf(db: Db): Membership[] {
  return visibleRows(db, 'players').flatMap((player) => membershipOfPlayer(player) ?? [])
}

/**
 * What a signed-in person may read (`@repo/domain` `read-rules.ts`), worked
 * out once per request: the API's lists and files and the named queries ask
 * the same rules of it. An actor with no row reads as themself, in no group.
 */
export function readerOf(db: Db, actorId: string): Reader {
  const found = actorFrom(db, actorId)
  const actor = found ?? actorId
  const selves = new Set<string>(found === undefined ? [] : playersOf(db, found))
  selves.add(actor)
  return readerFrom({
    actor,
    selves,
    /* Standing members of live groups only: a visitor Player or one who left is not one. */
    members: visibleMembershipsOf(db),
    links: db.rows('players'),
    days: hiredDays({
      selves,
      calls: heldCalls(db, visibleRows(db, 'openCalls')),
      groups: visibleRows(db, 'groups'),
    }),
  })
}

/** Lists read as a view of what is stored. */
const listedViews: { [Name in ResourceName]?: (db: Db) => Row<Name>[] } = {
  /* A linked Player shows its Person (`person-player.ts`). */
  players: (db) => visibleRows(shownView(db), 'players'),
}

/** A list as a reader gets it (`GET /api/v1/{resource}`): `visibleRows`, through its view. */
export function listedRows<Name extends ResourceName>(db: Db, name: Name): Row<Name>[] {
  const view = listedViews[name]
  return view === undefined ? visibleRows(db, name) : view(db)
}

/** The actor's membership in a group: their Player's there, while a member. */
function membershipIn(db: Db, groupId: GroupId, actor: Actor): Membership | undefined {
  const playerId = playerIn(db, groupId, actor)
  return membershipsOf(db).find((row) => row.groupId === groupId && row.playerId === playerId)
}

/** A person's standing in a group: their role there, or `outsider` (a visitor or someone who left too). */
export function standingIn(db: Db, groupId: GroupId, actor: Actor | undefined): Standing {
  if (actor === undefined) return 'outsider'
  return membershipIn(db, groupId, actor)?.role ?? 'outsider'
}

/** The groups the actor left: each Player of theirs whose standing is `left`, as a removal. */
export function departuresOf(db: Db, actor: Actor): ArchivedMembership[] {
  const mine = playersOf(db, actor)
  const archived: ArchivedMembership[] = []
  for (const playerId of mine) {
    const player = db.get('players', playerId)
    const standing = player?.standing
    if (player?.groupId === undefined || standing?.kind !== 'left') continue
    archived.push({
      id: player.membershipId ?? MembershipId.parse(player.id),
      groupId: player.groupId,
      playerId: player.id,
      role: standing.role,
      billing: standing.billing,
      attributes: player.attributes ?? {},
      ...(player.playstyles === undefined ? {} : { playstyles: player.playstyles }),
      ...(standing.invitedBy === undefined ? {} : { invitedBy: standing.invitedBy }),
      joinedAt: standing.joinedAt,
      ...(standing.leftAt === undefined ? {} : { leftAt: standing.leftAt }),
    })
  }
  return archived
}

/** Whether an invitation asks the actor: by their Person (P2) or by a Player of theirs. */
export function asksActor(
  db: Db,
  invitation: Pick<GroupInvitation, 'playerId' | 'personId'>,
  actor: Actor | undefined,
): boolean {
  if (actor === undefined) return false
  if (invitation.personId !== undefined) return invitation.personId === actor
  return isActor(db, actor, invitation.playerId)
}
