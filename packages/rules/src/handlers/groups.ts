import { heldCalls, storeCall } from '../call-applications'
/* The handlers of this area and what only they use (C22.8 step 8), moved from `backend.ts` as they were. */
import {
  type Action,
  type Attributes,
  type Billing,
  birthDateParts,
  can,
  type CommandData,
  type CommandPermission,
  commandPermissions,
  type CopiedPart,
  displayName,
  type ErasedUpload,
  erasureDueAt,
  type ErasureRequest,
  forgottenName,
  forgottenPlayer,
  type GroupId,
  type GroupInvitation,
  groupTimeZone,
  Instant,
  invitationBlock,
  inviteState,
  isMinorOn,
  joinWayOf,
  mayHavePhoto,
  type MemberRole,
  type Membership,
  namesUpload,
  nextForgottenNumber,
  type OpenCall,
  organizerMayUnlink,
  Person,
  type PersonId,
  reachOf as personReach,
  PersonTrait,
  type PhotoId,
  Player,
  type PlayerApplication,
  type PlayerCode,
  playerCodeOfId,
  PlayerId,
  type Playstyles,
  sameWallClock,
  type SessionId,
  soleOrganizerGroups,
  storedBilling,
  tieKey,
  uploadUsers,
  UsualSlots,
  whoSomeoneIs,
  renamedValue,
} from '@repo/domain'
import {
  departureOf,
  endMembership,
  memberNamed,
  newMemberPlayer,
  ownPlayerIn,
  personAsPlayer,
  personOf,
  playerIdFor,
  putMembership,
  restoreDeparture,
  sameId,
  shownPlayer,
  without,
} from '../person-player'
import { meetOnADay, repointGroup } from '../repoint'
import { asksActor, departuresOf, inCharge, membershipsOf, playersOf } from '../standing'
import { shownPosition, withStoredOverall, writtenAttributes } from '../stored-overall'
import {
  actingIn,
  allow,
  checkPlace,
  type Context,
  found,
  foundGroup,
  groupPicture,
  type Handlers,
  logLink,
  playerForPerson,
  probesOf,
  refuse,
  refuseTakenId,
  refuseTakenIds,
  releaseCourts,
  signedIn,
  standingOf,
  taken,
} from './shared'

const day = 24 * 60 * 60 * 1000

/**
 * Refuse unless the actor holds the command's `source` action in the group of
 * a Player it copies from (`addPlayers` `from`). A group they do not run is
 * answered as no such Player, so nothing is learnt by asking.
 */
function allowSource(ctx: Context, groupId: GroupId): void {
  let action: Action = 'roster.edit'
  if (ctx.command !== undefined) {
    const permission: CommandPermission = commandPermissions[ctx.command]
    if (permission.kind !== 'group' || permission.source === undefined) {
      throw new Error(`${ctx.command} copies from another group, which its entry does not name`)
    }
    action = permission.source
  }
  if (!can(standingOf(ctx, groupId, signedIn(ctx)), action)) refuse('notFound', 'Player not found')
}

/**
 * Someone already in the app, about to be brought into a group: there, not a
 * minor, not in the group yet, and within the actor's reach (`reachOf`): they
 * share a group, or the actor holds their code.
 */
function reachedPerson(
  ctx: Context,
  input: { groupId: GroupId; playerId: PlayerId; code?: PlayerCode | undefined },
  /** Offering them a Player of the group: being in it already is how a join is confirmed. */
  offering = false,
): Player {
  /* A Person (P2), shown as the Player rows of today read; else a player of today's shape. */
  const row = ctx.db.get('players', input.playerId)
  const person = ctx.db.get('people', row?.personId ?? input.playerId)
  /* Someone on their way out is found by no one, as if gone (C27.14): the same answer. */
  if (person?.erasure !== undefined) refuse('notFound', 'Player not found')
  const player =
    person === undefined ? found(row, 'Player') : shownPlayer(row ?? personAsPlayer(person), person)
  function groupsOf(players: ReadonlySet<string>): Set<GroupId> {
    return new Set(
      membershipsOf(ctx.db)
        .filter((membership) => players.has(membership.playerId))
        .map((membership) => membership.groupId),
    )
  }
  const playerGroups = groupsOf(
    person === undefined ? new Set([player.id]) : playersOf(ctx.db, person.id),
  )
  const reach = personReach({
    /* Every group the one searching is in, through any of their Players, not only the one they act as here. */
    viewerGroups: groupsOf(playersOf(ctx.db, signedIn(ctx))),
    playerGroups,
    player,
    code: input.code,
    at: ctx.now,
  })
  /* The same answer whether they do not exist or may not be reached: nothing is learnt by asking. */
  if (reach === undefined) refuse('notFound', 'Player not found')
  if (playerGroups.has(input.groupId) && !offering)
    refuse('conflict', 'Already in this group', { id: 'already', subject: 'group' })
  return player
}

/** A photo must have been uploaded for this very player. */
function playerPhoto(ctx: Context, playerId: PlayerId, photoId: PhotoId): PhotoId {
  const photo = found(ctx.db.get('photos', photoId), 'Photo')
  if (photo.playerId !== playerId) refuse('invalid', 'A photo of someone else')
  return photo.id
}

/**
 * The session an invite answers for: one of the invite's own group, not
 * deleted (C24.9). An id is the caller's word, and an attendance there would
 * count for another group's court and reviews.
 */
function inviteSession(ctx: Context, sessionId: SessionId, groupId: GroupId): void {
  const session = found(ctx.db.get('sessions', sessionId), 'Session')
  if (ctx.db.deletion('session', session.id)) refuse('notFound', 'Session not found')
  if (session.groupId !== groupId) refuse('invalid', 'Not a session of this group')
}

/** The signed-in actor as a Person: only a person edits themself, links or keeps a code. */
/**
 * Refused unless `groupIds` names the group of every one of `players`: an
 * erasure's command reads only the groups it names (`command-scopes.ts`), so
 * a Player left out would be left as it was.
 */
function everyGroupNamed(players: readonly Player[], groupIds: readonly string[]): void {
  const named = new Set(groupIds)
  if (players.some((player) => player.groupId === undefined || !named.has(player.groupId))) {
    refuse('invalid', 'Every group of this person must be named')
  }
}

/**
 * A Player with its link moved to the other field, in the same place: held
 * aside and given back, the row is exactly what it was, to the order of its
 * fields.
 */
function renamedKey(
  player: Player,
  from: 'personId' | 'erasureHold',
  to: 'personId' | 'erasureHold',
): Player {
  return Player.parse(
    Object.fromEntries(
      Object.entries(player).map(([key, value]) => [key === from ? to : key, value]),
    ),
  )
}

/**
 * An open call without what the erased person still had pending in it: a
 * player's application is withdrawn, as they could have done; a team's,
 * which has no such state, goes.
 */
/**
 * An upload the erasure names as theirs and unused: uploaded by them, kept
 * where the name says, and named by no row that would show it. Anything else
 * refuses the erasure: what a group still uses stays with the group.
 */
function unusedUpload(
  ctx: Context,
  upload: ErasedUpload,
  selves: ReadonlySet<string>,
): { table: 'photos' | 'attachments' | 'mediaFiles'; id: string } {
  const row =
    upload.kind === 'photo'
      ? ctx.db.get('photos', upload.id)
      : upload.kind === 'attachment'
        ? ctx.db.get('attachments', upload.id)
        : ctx.db.get('mediaFiles', upload.id)
  if (row === undefined || !selves.has(row.uploadedBy)) {
    refuse('invalid', 'An upload named is not theirs')
  }
  const where =
    upload.kind === 'photo'
      ? 'playerId' in row && row.playerId === upload.playerId
      : upload.kind === 'attachment'
        ? 'groupId' in row && row.groupId === upload.groupId
        : 'owner' in row && JSON.stringify(row.owner) === JSON.stringify(upload.owner)
  if (!where) refuse('invalid', 'An upload named is kept elsewhere')
  for (const resource of uploadUsers[upload.kind]) {
    if (ctx.db.rows(resource).some((user) => namesUpload(user, upload.id))) {
      refuse('conflict', 'An upload named is in use', { id: 'inUse' })
    }
  }
  const table =
    upload.kind === 'photo' ? 'photos' : upload.kind === 'attachment' ? 'attachments' : 'mediaFiles'
  return { table, id: upload.id }
}

function withoutPendingOf(call: OpenCall, selves: ReadonlySet<string>): OpenCall {
  if (call.kind === 'competitionEntry') {
    return {
      ...call,
      applications: call.applications.filter(
        (application) => !(selves.has(application.playerId) && application.status === 'pending'),
      ),
    }
  }
  return {
    ...call,
    applications: call.applications.map((application): PlayerApplication => {
      const open = application.status === 'pending' || application.status === 'invited'
      return selves.has(application.playerId) && open
        ? { ...application, status: 'withdrawn' }
        : application
    }),
  }
}

function actingPerson(ctx: Context): Person {
  return personOf(ctx.db, signedIn(ctx)) ?? refuse('forbidden', 'This needs a person')
}

/** `undefined` keeps what was there, `null` clears it. */
function edited<Row extends object>(row: Row, change: object): Row {
  const given = Object.entries(change).filter(([, value]) => value !== undefined)
  const changed = new Set(given.map(([key]) => key))
  return Object.fromEntries([
    ...Object.entries(row).filter(([key]) => !changed.has(key)),
    ...given.filter(([, value]) => value !== null),
  ]) as Row
}

type ProfileChange = Omit<CommandData<'updatePerson'>, never>

/**
 * A profile (a Person, or a group's record of someone) with a change, checked
 * as `updatePlayerDetails` always checked it. `photoOwner` is whose picture a
 * new photo must be.
 */
function editedProfile<Row extends Player | Person>(
  ctx: Context,
  row: Row,
  input: ProfileChange,
  photoOwner: string,
): Row {
  if (typeof input.photo === 'string') {
    if (!mayHavePhoto(row, ctx.now)) refuse('invalid', 'No photos of a minor')
    const photo = found(ctx.db.get('photos', input.photo), 'Photo')
    if (photo.playerId !== photoOwner && photo.personId !== photoOwner) {
      refuse('invalid', 'A photo of someone else')
    }
  }
  if (typeof input.birthDate === 'string') {
    /* By year alone: a birth date may be only a year, and its exact age is then not known. */
    const years = Number(ctx.now.slice(0, 4)) - birthDateParts(input.birthDate).year
    if (years < 5 || years > 110) refuse('invalid', 'Not a plausible birth date')
  }
  /* A minor's body measurements are not asked for, as their birth date is not. */
  if (isMinorOn(row, ctx.now) && (Boolean(input.heightCm) || Boolean(input.weightKg))) {
    refuse('invalid', 'Not asked of a minor')
  }
  /* The rule holds on the result: the main position as it will be, against the list as it will be. */
  const main = input.position === undefined ? row.position : (input.position ?? undefined)
  if (main !== undefined && input.otherPositions?.includes(main)) {
    refuse('invalid', 'The main position is not another one')
  }
  /* A former other position taken as the main one leaves that list. */
  const promoted = input.position ?? undefined
  const others =
    input.otherPositions === undefined &&
    promoted !== undefined &&
    row.otherPositions?.includes(promoted)
      ? { otherPositions: row.otherPositions.filter((other) => other !== promoted) }
      : {}
  return edited(row, { ...input, ...others })
}

function editedPerson(ctx: Context, person: Person, input: ProfileChange): Person {
  return Person.parse(editedProfile(ctx, person, input, person.id))
}

/**
 * An organizer's edit of a group's Player (`updatePlayer`): the group's
 * record while unlinked, its name and playing values over the Person's while
 * linked. Answers the group it was edited in.
 */
function playerEdit(ctx: Context, player: Player, change: ProfileChange): GroupId {
  const actor = signedIn(ctx)
  /* A player of today's shape is edited by an organizer of a group they are in. */
  const groupId =
    player.groupId ??
    membershipsOf(ctx.db).find(
      (row) =>
        row.playerId === player.id && can(standingOf(ctx, row.groupId, actor), 'roster.edit'),
    )?.groupId ??
    refuse('forbidden', 'Not your profile')
  allow(ctx, groupId, 'roster.edit')
  if (taken(player)) {
    if (whoSomeoneIs.some((trait) => change[trait] !== undefined)) {
      refuse('forbidden', 'Who someone is is theirs to say')
    }
  }
  ctx.db.put('players', Player.parse(editedProfile(ctx, player, change, player.id)))
  return groupId
}

/** A member's role or billing changed, where the membership lives. */
function changeStanding(
  ctx: Context,
  membership: Membership,
  input: { role?: MemberRole | undefined; billing?: Billing | undefined },
): void {
  const demotesLastAdmin =
    inCharge(ctx.db, membership) &&
    input.role !== undefined &&
    input.role !== 'admin' &&
    adminCount(ctx, membership.groupId) === 1
  if (demotesLastAdmin)
    refuse('conflict', 'A group needs at least one organizer', { id: 'lastOne', subject: 'group' })
  if (input.role === undefined && input.billing === undefined) return
  putMembership(ctx.db, {
    ...membership,
    ...(input.role === undefined ? {} : { role: input.role }),
    ...(input.billing === undefined ? {} : { billing: storedBilling(input.billing) }),
  })
}

/**
 * What a new Player takes from another group's (`addPlayers` `from`): only
 * by someone who organizes both groups, never history, money, reviews or
 * ties. The record is the group's, never a linked Person's.
 */
function copiedFrom(
  ctx: Context,
  groupId: GroupId,
  from: { playerId: PlayerId; take: readonly CopiedPart[] },
): { record: Partial<Player>; attributes?: Attributes; playstyles?: Playstyles } {
  const source = found(ctx.db.get('players', from.playerId), 'Player')
  const sourceGroup =
    source.groupId ??
    membershipsOf(ctx.db).find((row) => row.playerId === source.id)?.groupId ??
    refuse('notFound', 'Player not found')
  if (sourceGroup === groupId) refuse('invalid', 'Started from another group')
  allowSource(ctx, sourceGroup)
  const take = new Set(from.take)
  const record = Object.fromEntries(
    PersonTrait.options.flatMap((trait) =>
      trait !== 'photo' && take.has(trait as CopiedPart) && source[trait] !== undefined
        ? [[trait, source[trait]]]
        : [],
    ),
  ) as Partial<Player>
  const view =
    membershipsOf(ctx.db).find(
      (row) => row.groupId === sourceGroup && row.playerId === source.id,
    ) ?? departuresOf(ctx.db, source.id).find((row) => row.groupId === sourceGroup)
  return {
    record,
    ...(take.has('attributes') && view !== undefined ? { attributes: view.attributes } : {}),
    ...(take.has('playstyles') && view?.playstyles !== undefined
      ? { playstyles: view.playstyles }
      : {}),
  }
}

/**
 * Join two Players of one group (design section 3.9): every row of the
 * group naming `merge` names `keep`, and `merge` goes. Refused when they met
 * on one day. `keep` keeps the better standing of the two (a member over one
 * who left over a visitor) and its own view. Both members, it keeps the
 * higher role of the two: an organizer who takes a record of themself stays
 * one, and no one gets a role neither Player held.
 */
function joinPlayers(
  ctx: Context,
  groupId: GroupId,
  keep: Player,
  merge: Player,
  who: { by: PlayerId } | { personId: PersonId },
): Player {
  if (meetOnADay(ctx.db, groupId, keep.id, merge.id)) {
    refuse('conflict', 'Both were there on one day: correct that day first', { id: 'sameDay' })
  }
  const rank = { member: 0, left: 1, visitor: 2 } as const
  const better =
    merge.standing !== undefined &&
    (keep.standing === undefined || rank[merge.standing.kind] < rank[keep.standing.kind])
  repointGroup(ctx.db, groupId, new Map([[merge.id, keep.id]]))
  const kept = found(ctx.db.get('players', keep.id), 'Player')
  const next: Player =
    better && merge.standing !== undefined
      ? {
          ...kept,
          standing: merge.standing,
          ...(merge.membershipId === undefined ? {} : { membershipId: merge.membershipId }),
          ...(kept.attributes === undefined && merge.attributes !== undefined
            ? { attributes: merge.attributes }
            : {}),
        }
      : withRoleOf(kept, merge)
  ctx.db.put('players', next)
  ctx.db.remove('players', merge.id)
  /* After the repoint, which would otherwise rename the line's `merged` too. */
  logLink(ctx, {
    kind: 'joined',
    groupId,
    playerId: next.id,
    merged: merge.id,
    mergedName: displayName(merge),
    ...(merge.forgotten === undefined ? {} : { mergedForgotten: merge.forgotten }),
    ...who,
  })
  return next
}

const roleRank = { admin: 0, member: 1, guest: 2 } as const

/** `keep` with the role of `merge` when both are members and that role is higher. */
function withRoleOf(keep: Player, merge: Player): Player {
  const standing = keep.standing
  const other = merge.standing
  if (standing?.kind !== 'member' || other?.kind !== 'member') return keep
  if (roleRank[other.role] >= roleRank[standing.role]) return keep
  return { ...keep, standing: { ...standing, role: other.role } }
}

/**
 * Link a Player of a group to a Person, both sides having agreed (the
 * caller checked the offer). Should the person already have a Player in that
 * group, the two are joined (design section 3.9): the person confirmed by
 * accepting. The Person's empty fields among `take` are filled from the
 * Player's record.
 */
function linkTo(
  ctx: Context,
  person: Person,
  player: Player,
  take: readonly PersonTrait[],
  via: 'invitation' | 'claim',
): void {
  const groupId = player.groupId ?? refuse('notFound', 'Player not found')
  if (taken(player))
    refuse('conflict', 'Someone is linked to this player', { id: 'linked', subject: 'player' })
  const mine = ownPlayerIn(ctx.db, groupId, person.id)
  let linked: Player = { ...player, personId: person.id, linkedAt: ctx.now }
  if (mine !== undefined && mine.id !== player.id) {
    /* The account's own profile keeps its id, which is its Person's (section 2.5). */
    const [keep, merge] = sameId(mine.id, person.id) ? [mine, player] : [player, mine]
    const joined = joinPlayers(ctx, groupId, keep, merge, { personId: person.id })
    linked = { ...joined, personId: person.id, linkedAt: ctx.now }
  }
  ctx.db.put('players', linked)
  logLink(ctx, { kind: 'linked', groupId, playerId: linked.id, personId: person.id, via })
  const filled = Object.fromEntries(
    take.flatMap((trait) =>
      person[trait] === undefined && player[trait] !== undefined ? [[trait, player[trait]]] : [],
    ),
  )
  if (Object.keys(filled).length > 0) ctx.db.put('people', Person.parse({ ...person, ...filled }))
}

/** A Person with a new code, or none. A code is unique among Persons and Players alike. */
function personWithCode(ctx: Context, person: Person, code: PlayerCode | null): Person {
  const rest = without(person, ['code'])
  if (code === null) return rest
  if (codeTaken(ctx, person, code)) refuse('conflict', 'This code is taken', { id: 'inUse' })
  return { ...rest, code }
}

/** Whether someone else holds this code. */
function codeTaken(ctx: Context, person: Person, code: PlayerCode): boolean {
  const holders = probesOf(ctx).codeHolders(code)
  return (
    holders.people.some((row) => row.id !== person.id && row.code === code) ||
    holders.players.some((row) => !sameId(row.id, person.id) && row.code === code)
  )
}

/** How many codes a mint tries before it gives up: with a million live codes, one in a million is taken. */
const mintTries = 5

/**
 * A code nobody holds, minted here from ids the server mints (`playerCodeOfId`),
 * so the command run again mints the same one. Refused `conflict` in the
 * near-impossible case that every try is taken: asking again tries others.
 */
function mintedCode(ctx: Context, person: Person): PlayerCode {
  for (let attempt = 0; attempt < mintTries; attempt++) {
    const code = playerCodeOfId(ctx.newId())
    if (code !== person.code && !codeTaken(ctx, person, code)) return code
  }
  return refuse('conflict', 'No free code was found: ask again', { id: 'retry' })
}

/** The membership an accepted invitation starts. */
function invitedMembership(
  ctx: Context,
  invitation: GroupInvitation,
  playerId: PlayerId,
): Membership {
  return {
    id: invitation.membershipId,
    groupId: invitation.groupId,
    playerId,
    role: invitation.role,
    billing: storedBilling('unset'),
    attributes: {},
    invitedBy: invitation.invitedBy,
    joinedAt: ctx.now,
  }
}

function adminCount(ctx: Context, groupId: GroupId): number {
  return membershipsOf(ctx.db).filter((row) => row.groupId === groupId && inCharge(ctx.db, row))
    .length
}

/** The handlers of this area, spread into `handlers` in `backend.ts`. */
export const groupsHandlers = {
  createGroup(ctx, input) {
    foundGroup(ctx, input)
  },
  addPlayers(ctx, input) {
    const actor = allow(ctx, input.groupId, 'roster.edit')
    const rates = input.players.some(
      (person) =>
        person.attributes !== undefined ||
        person.playstyles !== undefined ||
        person.from?.take.some((part) => part === 'attributes' || part === 'playstyles') === true,
    )
    if (rates) allow(ctx, input.groupId, 'ratings.edit')
    for (const person of input.players) {
      const { playerId, membershipId, attributes, playstyles, role, billing, from, ...given } =
        person
      refuseTakenIds(ctx, { playerId, membershipId })
      const copied = from === undefined ? undefined : copiedFrom(ctx, input.groupId, from)
      const details = { ...given, ...copied?.record }
      /* No position is a position nobody said: none is assumed. */
      const position = details.position
      if (position !== undefined && details.otherPositions?.includes(position)) {
        refuse('invalid', 'The main position is not another one')
      }
      if (given.photo !== undefined) playerPhoto(ctx, playerId, given.photo)
      const membership: Membership = {
        id: membershipId,
        groupId: input.groupId,
        playerId,
        role: role ?? 'member',
        billing: storedBilling(billing ?? 'unset'),
        attributes: withStoredOverall(copied?.attributes ?? attributes ?? {}, position),
        ...((copied?.playstyles ?? playstyles) === undefined
          ? {}
          : { playstyles: copied?.playstyles ?? playstyles }),
        invitedBy: actor,
        joinedAt: ctx.now,
      }
      ctx.db.put(
        'players',
        Player.parse(
          newMemberPlayer({
            id: playerId,
            groupId: input.groupId,
            membership,
            record: { ...details, ageBand: 'adult' },
            at: ctx.now,
          }),
        ),
      )
    }
  },
  removeMember(ctx, input) {
    const membership = found(memberNamed(ctx.db, input), 'Member')
    allow(ctx, membership.groupId, 'roster.edit')
    if (inCharge(ctx.db, membership) && adminCount(ctx, membership.groupId) === 1) {
      refuse('conflict', 'A group needs at least one organizer', {
        id: 'lastOne',
        subject: 'group',
      })
    }
    /*
     * The Player and their history stay: only the membership ends, on this
     * day, and it can be put back.
     */
    endMembership(ctx.db, membership, ctx.now)
  },
  restoreMember(ctx, input) {
    const departure = found(
      departureOf(ctx.db, renamedValue(input.playerId, input.membershipId)),
      'Removed member',
    )
    allow(ctx, departure.groupId, 'roster.edit')
    const back = membershipsOf(ctx.db).some(
      (row) => row.groupId === departure.groupId && row.playerId === departure.playerId,
    )
    if (back) refuse('conflict', 'Already in this group', { id: 'already', subject: 'group' })
    /* Back as it was before it ended. */
    restoreDeparture(ctx.db, departure)
  },
  updatePerson(ctx, input) {
    const person = actingPerson(ctx)
    ctx.db.put('people', editedPerson(ctx, person, input))
  },
  updatePlayer(ctx, input) {
    const { playerId, role, billing, ...change } = input
    const player = found(ctx.db.get('players', playerId), 'Player')
    const groupId = playerEdit(ctx, player, change)
    if (role === undefined && billing === undefined) return
    const membership = found(
      membershipsOf(ctx.db).find((row) => row.groupId === groupId && row.playerId === player.id),
      'Member',
    )
    changeStanding(ctx, membership, { role, billing })
  },
  linkPlayer(ctx, input) {
    const person = actingPerson(ctx)
    const player = found(ctx.db.get('players', input.playerId), 'Player')
    const groupId = player.groupId ?? refuse('notFound', 'Player not found')
    const invitation = ctx.db
      .rows('groupInvitations')
      .find(
        (row) =>
          row.status === 'pending' &&
          row.groupId === groupId &&
          row.linkPlayerId === player.id &&
          asksActor(ctx.db, row, person.id),
      )
    /* Both sides agree: the group by inviting, the person by linking (a claim link is `claimProfile`). */
    if (invitation === undefined) refuse('forbidden', 'Nobody offered this player')
    linkTo(ctx, person, player, input.take ?? [], 'invitation')
    ctx.db.put('groupInvitations', { ...invitation, status: 'accepted', closedAt: ctx.now })
  },
  unlinkPlayer(ctx, input) {
    const actor = signedIn(ctx)
    const player = found(ctx.db.get('players', input.playerId), 'Player')
    const groupId = player.groupId ?? refuse('notFound', 'Player not found')
    if (player.personId === undefined)
      refuse('conflict', 'Nobody is linked to this player', { id: 'alreadyDone' })
    /*
     * The account's own profile from before Person and Player shares its id
     * with the Person: it is theirs by the account itself, not by a link
     * anyone made, so it is not unlinked (docs/design/person-player.md,
     * section 2.5). Leaving the group is how that ends.
     */
    if (sameId(player.id, player.personId))
      refuse('conflict', 'This is their own profile', { id: 'linked', subject: 'account' })
    const personId = player.personId
    const by = personId === actor ? undefined : allow(ctx, groupId, 'roster.edit')
    if (by !== undefined && !organizerMayUnlink(player.linkedAt, ctx.now)) {
      refuse('forbidden', 'Only the person may end a link after 30 days')
    }
    if (player.standing?.kind === 'member' && player.standing.role === 'admin') {
      if (adminCount(ctx, groupId) === 1)
        refuse('conflict', 'A group needs at least one organizer', {
          id: 'lastOne',
          subject: 'group',
        })
    }
    ctx.db.put('players', without(player, ['personId', 'linkedAt']))
    logLink(ctx, {
      kind: 'unlinked',
      groupId,
      playerId: player.id,
      personId,
      ...(by === undefined ? {} : { by }),
    })
  },
  restoreOrganizer(ctx, input) {
    /* The operator's door for erasures: shut with them. */
    if (!ctx.open.erasures) refuse('unavailable', 'Erasures are not open yet')
    const player = actingIn(ctx, input.groupId)
    const membership = membershipsOf(ctx.db).find(
      (row) => row.groupId === input.groupId && row.playerId === player,
    )
    if (membership === undefined) refuse('forbidden', 'Only a member is made an organizer')
    if (membership.role === 'admin')
      refuse('conflict', 'Already an organizer of this group', {
        id: 'already',
        subject: 'organizer',
      })
    putMembership(ctx.db, { ...membership, role: 'admin' })
  },
  forgetPlayer(ctx, input) {
    const groupId = input.groupId
    allow(ctx, groupId, 'roster.edit')
    const player = found(ctx.db.get('players', input.playerId), 'Player')
    if (player.groupId !== groupId) refuse('notFound', 'Player is not in this group')
    if (!ctx.open.erasures) refuse('unavailable', 'Forgetting a player is not open yet')
    /* An account holder erases their own account; an organizer never does it for them. */
    if (player.personId !== undefined || player.erasureHold !== undefined) {
      refuse('conflict', 'A person holds this player', { id: 'linked', subject: 'player' })
    }
    if (player.forgotten !== undefined)
      refuse('conflict', 'Already forgotten', { id: 'alreadyDone' })
    const number = nextForgottenNumber(
      ctx.db.rows('players').filter((row) => row.groupId === groupId),
      ctx.db.rows('playerLinks').filter((line) => line.groupId === groupId),
    )
    ctx.db.put('players', forgottenPlayer(player, number))
    /*
     * The names of the Players joined into it, which the log of links kept:
     * they were the same person. The one rewrite of that log besides a join's.
     */
    for (const line of ctx.db.rows('playerLinks')) {
      if (line.kind === 'joined' && line.playerId === player.id) {
        ctx.db.put('playerLinks', { ...line, mergedName: forgottenName(number) })
      }
    }
    /* Every face of them, the one shown and any left over: the server stops keeping the files. */
    for (const photo of ctx.db.rows('photos')) {
      if (photo.playerId === player.id) ctx.db.remove('photos', photo.id)
    }
  },
  mergePlayers(ctx, input) {
    const by = allow(ctx, input.groupId, 'roster.edit')
    const keep = found(ctx.db.get('players', input.keep), 'Player')
    const merge = found(ctx.db.get('players', input.merge), 'Player')
    if (keep.id === merge.id) refuse('invalid', 'A join is of two players')
    if (keep.groupId !== input.groupId || merge.groupId !== input.groupId) {
      refuse('notFound', 'Player is not in this group')
    }
    if (taken(keep) || taken(merge)) {
      refuse('forbidden', 'A linked player is joined by the person: offer them the other one')
    }
    joinPlayers(ctx, input.groupId, keep, merge, { by })
  },
  setPersonCode(ctx, input) {
    const person = actingPerson(ctx)
    if (isMinorOn(person, ctx.now)) refuse('forbidden', 'A minor is never found by a code')
    /* Someone on their way out is found by no one: a code now would undo that (C27.14). */
    if (person.erasure !== undefined)
      refuse('conflict', 'A request to erase this account is waiting', {
        id: 'already',
        subject: 'erasure',
      })
    /* The API mints the code: one a device chose could be chosen by anyone (C27.16). */
    const code =
      input.code === null || ctx.mintsCodes !== true ? input.code : mintedCode(ctx, person)
    ctx.db.put('people', personWithCode(ctx, person, code))
  },
  requestErasure(ctx, input) {
    const person = actingPerson(ctx)
    if (person.erasure !== undefined) {
      /* The same request again (a retry of the page) changes nothing; another waits on the first. */
      if (person.erasure.id === input.erasureId) return
      refuse('conflict', 'A request to erase this account is already waiting', {
        id: 'already',
        subject: 'erasure',
      })
    }
    const theirs = ctx.db.rows('players').filter((row) => row.personId === person.id)
    everyGroupNamed(theirs, input.groupIds)
    const selves = new Set<string>([person.id, ...theirs.map((row) => row.id)])
    /* What asks them waits on nobody now: withdrawn, and asked again by a cancel. */
    const asking = ctx.db
      .rows('groupInvitations')
      .filter(
        (row) =>
          row.status === 'pending' && (row.personId === person.id || selves.has(row.playerId)),
      )
    const named = new Set<string>(input.groupIds)
    if (asking.some((row) => !named.has(row.groupId))) {
      refuse('invalid', 'Every group of this person must be named')
    }
    /* A deleted group needs nobody in charge: handing over or deleting are the two ways out. */
    const organizers = membershipsOf(ctx.db)
      .filter((membership) => inCharge(ctx.db, membership))
      .filter((membership) => ctx.db.deletion('group', membership.groupId) === undefined)
      .map((membership) => ({ groupId: membership.groupId, playerId: membership.playerId }))
    const left = new Set<string>(input.orphaning ?? [])
    const alone = soleOrganizerGroups(selves, organizers).filter((group) => !left.has(group))
    if (alone.length > 0) {
      refuse('conflict', `Only organizer of ${alone.join(', ')}: hand it over or delete it first`, {
        id: 'lastOne',
        subject: 'account',
      })
    }
    /* Held aside, not ended: the groups see each Player unlinked, and a cancel links it back. */
    for (const player of theirs)
      ctx.db.put('players', renamedKey(player, 'personId', 'erasureHold'))
    for (const row of asking) {
      ctx.db.put('groupInvitations', { ...row, status: 'withdrawn', closedAt: ctx.now })
    }
    const request: ErasureRequest = {
      id: input.erasureId,
      askedAt: ctx.now,
      dueAt: erasureDueAt(ctx.now),
      ...(person.code === undefined ? {} : { code: person.code }),
      ...(asking.length === 0 ? {} : { invitations: asking.map((row) => row.id) }),
    }
    ctx.db.put('people', { ...without(person, ['code']), erasure: request })
  },
  cancelErasure(ctx, input) {
    const person = actingPerson(ctx)
    const request = person.erasure
    if (request === undefined) return
    if (request.id !== input.erasureId)
      refuse('conflict', 'Another request is waiting', { id: 'changed', subject: 'erasure' })
    const held = ctx.db.rows('players').filter((row) => row.erasureHold === person.id)
    everyGroupNamed(held, input.groupIds)
    for (const player of held) ctx.db.put('players', renamedKey(player, 'erasureHold', 'personId'))
    /* What the request withdrew asks again: nothing else closes an invitation to someone found by no one. */
    const named = new Set<string>(input.groupIds)
    for (const id of request.invitations ?? []) {
      const row = ctx.db.get('groupInvitations', id)
      if (row?.status !== 'withdrawn') continue
      if (!named.has(row.groupId)) refuse('invalid', 'Every group of this person must be named')
      ctx.db.put('groupInvitations', { ...without(row, ['closedAt']), status: 'pending' })
    }
    /* Their code comes back unless someone took it meanwhile: then they make a new one. */
    const code = request.code
    const holders = code === undefined ? undefined : probesOf(ctx).codeHolders(code)
    const free =
      holders !== undefined &&
      !holders.people.some((row) => row.id !== person.id && row.code === code) &&
      !holders.players.some((row) => !sameId(row.id, person.id) && row.code === code)
    ctx.db.put('people', {
      ...without(person, ['erasure']),
      ...(code !== undefined && free ? { code } : {}),
    })
  },
  erasePerson(ctx, input) {
    const person = actingPerson(ctx)
    const request =
      person.erasure ??
      refuse('conflict', 'No request to erase this person', { id: 'gone', subject: 'erasure' })
    if (request.id !== input.erasureId)
      refuse('conflict', 'Another request is waiting', { id: 'changed', subject: 'erasure' })
    if (input.early !== true && Date.parse(ctx.now) < Date.parse(request.dueAt)) {
      refuse('conflict', 'The grace has not ended', { id: 'notYet', subject: 'erasure' })
    }
    const held = ctx.db.rows('players').filter((row) => row.erasureHold === person.id)
    everyGroupNamed(held, input.groupIds)
    const selves = new Set<string>([person.id, ...held.map((row) => row.id)])
    /* Their photos, every one named: the server stops keeping the files of exactly these. */
    const photos = ctx.db
      .rows('photos')
      .filter((photo) => photo.personId === person.id || sameId(photo.playerId, person.id))
    const named = new Set<string>(input.photoIds)
    if (photos.some((photo) => !named.has(photo.id))) {
      refuse('invalid', 'Every photo of this person must be named')
    }
    const gone = new Set<string>(photos.map((photo) => photo.id))
    const unused = input.unusedUploads.map((upload) => unusedUpload(ctx, upload, selves))
    /*
     * Each Player stays the group's, as the group recorded it, with all its
     * history and money: only the link ends, for good, and a face of theirs
     * the group showed through it goes with them.
     */
    for (const player of held) {
      const kept = without(player, ['erasureHold', 'linkedAt'])
      ctx.db.put(
        'players',
        kept.photo !== undefined && gone.has(kept.photo) ? without(kept, ['photo']) : kept,
      )
      if (player.groupId === undefined) continue
      logLink(ctx, {
        kind: 'unlinked',
        groupId: player.groupId,
        playerId: player.id,
        personId: person.id,
        erased: true,
      })
    }
    /*
     * Organizing is something a person does: with nobody behind the Player,
     * the role ends, so a group left with none (decision C) counts none and
     * the member who takes it over is its only organizer.
     */
    for (const membership of membershipsOf(ctx.db)) {
      if (membership.role === 'admin' && selves.has(membership.playerId)) {
        putMembership(ctx.db, { ...membership, role: 'member' })
      }
    }
    for (const photo of photos) ctx.db.remove('photos', photo.id)
    for (const upload of unused) ctx.db.remove(upload.table, upload.id)
    for (const post of ctx.db.rows('availabilities')) {
      if (selves.has(post.playerId)) ctx.db.remove('availabilities', post.id)
    }
    /* What they vouched is their word: it goes with them. Vouches for their Players are the group's. */
    for (const vouch of ctx.db.rows('vouches')) {
      if (selves.has(vouch.voucherId)) ctx.db.remove('vouches', vouch.id)
    }
    for (const invitation of ctx.db.rows('groupInvitations')) {
      const theirs = invitation.personId === person.id || selves.has(invitation.playerId)
      if (!theirs || invitation.status !== 'pending') continue
      ctx.db.put('groupInvitations', { ...invitation, status: 'withdrawn', closedAt: ctx.now })
    }
    for (const call of heldCalls(ctx.db, ctx.db.rows('openCalls'))) {
      const open = call.applications.some(
        (application) =>
          selves.has(application.playerId) &&
          (application.status === 'pending' || application.status === 'invited'),
      )
      if (!open) continue
      storeCall(ctx.db, withoutPendingOf(call, selves))
    }
    for (const item of ctx.db.rows('media')) {
      if (!item.players.some((id) => selves.has(id))) continue
      ctx.db.put('media', { ...item, players: item.players.filter((id) => !selves.has(id)) })
    }
    ctx.db.remove('people', person.id)
  },
  setEntryPolicy(ctx, input) {
    allow(ctx, input.groupId, 'policy.edit')
    const group = found(ctx.db.get('groups', input.groupId), 'Group')
    ctx.db.put('groups', { ...group, entryPolicy: input.policy })
  },
  setKeeperView(ctx, input) {
    allow(ctx, input.groupId, 'policy.edit')
    const group = found(ctx.db.get('groups', input.groupId), 'Group')
    ctx.db.put('groups', { ...group, keeperView: input.keeperView })
  },
  setGroupTimeZone(ctx, input) {
    allow(ctx, input.groupId, 'group.edit')
    const group = found(ctx.db.get('groups', input.groupId), 'Group')
    const was = groupTimeZone(group)
    ctx.db.put('groups', { ...group, timeZone: input.timeZone })
    if (was === input.timeZone) return
    /*
     * A day still to come was set for a day and time on the group's clock
     * (its usual day, or what was typed): it keeps them on the new one, or a
     * 09:00 slot would read 08:00 beside its own usual day. A day begun or
     * past keeps its instant, as every entry of the caixa does.
     */
    for (const session of ctx.db.rows('sessions')) {
      if (session.groupId !== group.id || session.status !== 'scheduled') continue
      const startsAt = sameWallClock(Date.parse(session.startsAt), was, input.timeZone)
      ctx.db.put('sessions', {
        ...session,
        startsAt: Instant.parse(new Date(startsAt).toISOString()),
      })
    }
  },
  setAttributes(ctx, input) {
    const membership = found(memberNamed(ctx.db, input), 'Member')
    const actor = allow(ctx, membership.groupId, 'ratings.edit')
    refuseTakenId(ctx, 'attributeChanges', input.changeId)
    const attributes = writtenAttributes(
      membership.attributes,
      input.attributes,
      shownPosition(ctx.db, membership.playerId),
    )
    putMembership(ctx.db, { ...membership, attributes })
    /* Append-only: what it was and what it is now, so the overall's rise or fall can be read. */
    ctx.db.put('attributeChanges', {
      id: input.changeId,
      groupId: membership.groupId,
      membershipId: membership.id,
      playerId: membership.playerId,
      before: membership.attributes,
      after: attributes,
      by: actor,
      at: ctx.now,
    })
  },
  saveAttributes(ctx, input) {
    const actor = allow(ctx, input.groupId, 'ratings.edit')
    /* All or none: every entry is checked before anything is written. */
    const memberships = input.entries.map((entry) => {
      const membership = found(memberNamed(ctx.db, entry), 'Member')
      if (membership.groupId !== input.groupId) {
        refuse('invalid', 'Every member must be of the group')
      }
      refuseTakenId(ctx, 'attributeChanges', entry.changeId)
      return membership
    })
    if (new Set(input.entries.map((entry) => entry.changeId)).size !== input.entries.length) {
      refuse('conflict', 'This id is taken', { id: 'alreadySaved' })
    }
    input.entries.forEach((entry, index) => {
      const membership = memberships[index]
      if (!membership) return
      const attributes = writtenAttributes(
        membership.attributes,
        entry.attributes,
        shownPosition(ctx.db, membership.playerId),
      )
      putMembership(ctx.db, { ...membership, attributes })
      /* One line per player, all with the save's batch and time: one snapshot each. */
      ctx.db.put('attributeChanges', {
        id: entry.changeId,
        groupId: membership.groupId,
        membershipId: membership.id,
        playerId: membership.playerId,
        before: membership.attributes,
        after: attributes,
        batchId: input.batchId,
        by: actor,
        at: ctx.now,
      })
    })
  },
  setPlaystyles(ctx, input) {
    const membership = found(memberNamed(ctx.db, input), 'Member')
    allow(ctx, membership.groupId, 'ratings.edit')
    putMembership(ctx.db, { ...membership, playstyles: input.playstyles })
  },
  setTie(ctx, input) {
    allow(ctx, input.groupId, 'ties.edit')
    if (input.a === input.b) refuse('invalid', 'A tie is between two people')
    for (const id of [input.a, input.b]) {
      if (standingOf(ctx, input.groupId, id) === 'outsider') {
        refuse('notFound', 'Player is not in this group')
      }
    }
    const [a, b] = input.a < input.b ? [input.a, input.b] : [input.b, input.a]
    const pair = { groupId: input.groupId, a, b }
    if (input.kind === 'none') ctx.db.remove('ties', tieKey(pair))
    else ctx.db.put('ties', { ...pair, kind: input.kind })
  },
  setGroupIdentity(ctx, input) {
    allow(ctx, input.groupId, 'group.edit')
    const group = found(ctx.db.get('groups', input.groupId), 'Group')
    const next: typeof group = { ...group }
    if (input.name !== undefined) next.name = input.name
    if (input.shortName === null) delete next.shortName
    else if (input.shortName !== undefined) next.shortName = input.shortName
    if (input.icon === null) delete next.icon
    else if (input.icon !== undefined) next.icon = input.icon
    if (input.colour === null) delete next.colour
    else if (input.colour !== undefined) next.colour = input.colour
    if (input.avatar === null) delete next.avatar
    else if (input.avatar !== undefined) {
      /* As for a team: only a new picture is checked (`teamAvatar`). */
      if (input.avatar !== group.avatar) groupPicture(ctx, group.id, input.avatar)
      next.avatar = input.avatar
    }
    ctx.db.put('groups', next)
  },
  setGroupRotation(ctx, input) {
    allow(ctx, input.groupId, 'session.manage')
    const group = found(ctx.db.get('groups', input.groupId), 'Group')
    ctx.db.put('groups', { ...group, rotation: input.rotation })
  },
  setGroupSlot(ctx, input) {
    allow(ctx, input.groupId, 'group.edit')
    const group = found(ctx.db.get('groups', input.groupId), 'Group')
    /* A stored group always has its usual days; only a face goes without. */
    const usual = group.slots ?? []
    checkPlace(ctx, input.slot.venueId, input.slot.courtId)
    const known = usual.some((slot) => slot.id === input.slot.id)
    const next = known
      ? usual.map((slot) => (slot.id === input.slot.id ? input.slot : slot))
      : [...usual, input.slot]
    const slots = UsualSlots.safeParse(next)
    if (!slots.success) refuse('invalid', 'Too many usual days')
    ctx.db.put('groups', { ...group, slots: slots.data })
  },
  removeGroupSlot(ctx, input) {
    allow(ctx, input.groupId, 'group.edit')
    const group = found(ctx.db.get('groups', input.groupId), 'Group')
    const usual = group.slots ?? []
    found(
      usual.find((slot) => slot.id === input.slotId),
      'Slot',
    )
    const slots = UsualSlots.safeParse(usual.filter((slot) => slot.id !== input.slotId))
    if (!slots.success)
      refuse('conflict', 'A group keeps at least one usual day', {
        id: 'lastOne',
        subject: 'usualDay',
      })
    ctx.db.put('groups', { ...group, slots: slots.data })
  },
  setMainSlot(ctx, input) {
    allow(ctx, input.groupId, 'group.edit')
    const group = found(ctx.db.get('groups', input.groupId), 'Group')
    const usual = group.slots ?? []
    const main = found(
      usual.find((slot) => slot.id === input.slotId),
      'Slot',
    )
    ctx.db.put('groups', {
      ...group,
      slots: [main, ...usual.filter((slot) => slot.id !== input.slotId)],
    })
  },
  createInvite(ctx, input) {
    const actor = allow(ctx, input.groupId, 'session.manage')
    if (input.sessionId !== undefined) inviteSession(ctx, input.sessionId, input.groupId)
    /*
     * The caller draws the codes: never let one replace an invite that exists,
     * another group's included. A taken one is redrawn from the caller's
     * spares, in their order, so a replayed command takes the same code.
     */
    const code = [input.inviteId, ...(input.spares ?? [])].find(
      (candidate) => ctx.db.get('invites', candidate) === undefined,
    )
    if (code === undefined) refuse('conflict', 'This id is taken', { id: 'alreadySaved' })
    ctx.db.put('invites', {
      id: code,
      groupId: input.groupId,
      ...(input.sessionId === undefined ? {} : { sessionId: input.sessionId }),
      requires: input.requires,
      maxUses: 30,
      uses: 0,
      expiresAt: Instant.parse(new Date(new Date(ctx.now).getTime() + 7 * day).toISOString()),
      createdBy: actor,
    })
  },
  joinByInvite(ctx, input) {
    const invite = found(ctx.db.get('invites', input.inviteId), 'Invite')
    if (inviteState(invite, ctx.now) !== 'open')
      refuse('conflict', 'This invite is closed', { id: 'closed', subject: 'invitation' })
    /*
     * The prototype's phone step takes any four digits, so only it trusts
     * `phoneConfirmed`. Elsewhere no code is ever sent: a signed-in account
     * is what such an invite asks for, and nobody is marked as confirmed.
     */
    const phoneConfirmed = ctx.simulatedChecks && input.phoneConfirmed
    if (invite.requires !== 'nothing') {
      if (!ctx.simulatedChecks) signedIn(ctx)
      else if (!phoneConfirmed) refuse('forbidden', 'This invite asks for a confirmed phone')
    }
    /*
     * A Person who follows the link joins with their own Player there, never
     * a second one (design section 6.3); anyone else gets a Player of the
     * group's own, unlinked, named as they typed.
     */
    const person = personOf(ctx.db, ctx.actor)
    const own = person === undefined ? undefined : ownPlayerIn(ctx.db, invite.groupId, person.id)
    if (own === undefined)
      refuseTakenIds(ctx, { playerId: input.playerId, membershipId: input.membershipId })
    /* An invite is an explicit exception to the entry policy, so no policy check here. */
    const sessionId = invite.sessionId ?? input.sessionId
    const answered =
      sessionId === undefined || own === undefined
        ? undefined
        : ctx.db
            .rows('attendances')
            .find((row) => row.sessionId === sessionId && row.playerId === own.id)
    if (sessionId !== undefined) {
      /* The stored one too: an invite made before this check may name another group's. */
      inviteSession(ctx, sessionId, invite.groupId)
      if (answered === undefined) refuseTakenId(ctx, 'attendances', input.attendanceId)
    }
    const membership: Membership = {
      id: input.membershipId,
      groupId: invite.groupId,
      playerId: input.playerId,
      role: 'member',
      billing: storedBilling('unset'),
      attributes: {},
      invitedBy: invite.createdBy,
      joinedAt: ctx.now,
    }
    const playerId =
      person === undefined
        ? input.playerId
        : playerForPerson(ctx, invite.groupId, person.id, { id: input.playerId, membership })
    if (person === undefined) {
      ctx.db.put(
        'players',
        newMemberPlayer({
          id: input.playerId,
          groupId: invite.groupId,
          membership,
          record: {
            firstName: input.firstName,
            ...(input.lastName === undefined ? {} : { lastName: input.lastName }),
            /* Only a goalkeeper says where they play here: anyone else has no position yet. */
            ...(input.goalkeeper ? { position: 'goalkeeper' as const } : {}),
            ageBand: 'adult',
          },
          at: ctx.now,
        }),
      )
    }
    ctx.db.put('invites', { ...invite, uses: invite.uses + 1 })
    if (sessionId !== undefined) {
      ctx.db.put('attendances', {
        ...answered,
        id: answered?.id ?? input.attendanceId,
        sessionId,
        playerId,
        answer: input.answer,
        answeredAt: ctx.now,
        present: answered?.present ?? null,
      })
    }
  },
  deleteGroup(ctx, input) {
    found(ctx.db.get('groups', input.groupId), 'Group')
    const actor = allow(ctx, input.groupId, 'group.edit')
    const sessions = new Set(
      ctx.db
        .rows('sessions')
        .filter((row) => row.groupId === input.groupId)
        .map((row) => row.id),
    )
    const competitions = new Set(
      ctx.db
        .rows('competitions')
        .filter((row) => row.groupId === input.groupId)
        .map((row) => row.id),
    )
    releaseCourts(ctx, {
      group: input.groupId,
      sessions: [...sessions],
      competitions: [...competitions],
    })
    ctx.db.markDeleted({ kind: 'group', id: input.groupId, by: actor, at: ctx.now })
  },
  restoreGroup(ctx, input) {
    found(ctx.db.get('groups', input.groupId), 'Group')
    if (!ctx.db.deletion('group', input.groupId)) return
    allow(ctx, input.groupId, 'group.edit')
    ctx.db.unmarkDeleted('group', input.groupId)
  },
  revokeInvite(ctx, input) {
    const invite = found(ctx.db.get('invites', input.inviteId), 'Invite')
    allow(ctx, invite.groupId, 'session.manage')
    if (invite.expiresAt <= ctx.now) return
    ctx.db.put('invites', { ...invite, expiresAt: ctx.now })
  },
  inviteToGroup(ctx, input) {
    const actor = allow(ctx, input.groupId, 'roster.edit')
    const offered =
      input.linkPlayerId === undefined
        ? undefined
        : found(ctx.db.get('players', input.linkPlayerId), 'Player')
    if (offered !== undefined) {
      if (offered.groupId !== input.groupId) refuse('notFound', 'Player is not in this group')
      if (taken(offered))
        refuse('conflict', 'Someone is linked to this player', { id: 'linked', subject: 'player' })
    }
    /* Offering a Player to someone already in the group is how the person confirms a join (section 3.9). */
    const asked = {
      groupId: input.groupId,
      playerId: PlayerId.parse(renamedValue(input.personId, input.playerId)),
      ...(input.code === undefined ? {} : { code: input.code }),
    }
    const player = reachedPerson(ctx, asked, offered !== undefined)
    if (joinWayOf(player) !== 'invitation') refuse('invalid', 'Nobody to ask: add them')
    if (ctx.db.get('groupInvitations', input.invitationId)) {
      refuse('conflict', 'This invitation id is taken', { id: 'alreadySaved' })
    }
    refuseTakenIds(ctx, { membershipId: input.membershipId })
    /* The invitee is a Person, whose id fills `playerId` too so the release before reads it. */
    const person = personOf(ctx.db, player.personId ?? player.id)
    const invitee = PlayerId.parse(person?.id ?? player.id)
    /* Looked up under the id the invitation is kept under: found by a group's Player, asked as a Person. */
    const block = invitationBlock(
      ctx.db.rows('groupInvitations'),
      { groupId: input.groupId, playerId: invitee },
      ctx.now,
    )
    if (block === 'pending')
      refuse('conflict', 'Already invited', { id: 'already', subject: 'invitation' })
    if (block === 'declined')
      refuse('conflict', 'They said no not long ago', { id: 'declinedRecently' })
    ctx.db.put('groupInvitations', {
      id: input.invitationId,
      groupId: input.groupId,
      playerId: invitee,
      ...(person === undefined ? {} : { personId: person.id }),
      ...(offered === undefined ? {} : { linkPlayerId: offered.id }),
      membershipId: input.membershipId,
      role: input.role ?? 'member',
      invitedBy: actor,
      invitedAt: ctx.now,
      status: 'pending',
    })
  },
  answerGroupInvitation(ctx, input) {
    const invitation = found(ctx.db.get('groupInvitations', input.invitationId), 'Invitation')
    const actor = signedIn(ctx)
    if (!asksActor(ctx.db, invitation, actor)) refuse('forbidden', 'Not your invitation')
    if (invitation.status !== 'pending')
      refuse('conflict', 'This invitation is closed', { id: 'closed', subject: 'invitation' })
    const person = personOf(ctx.db, actor)
    /* Offered a Player of the group: accepting links it, joining any Player they have there. */
    if (input.accept && invitation.linkPlayerId !== undefined) {
      if (person === undefined) refuse('forbidden', 'This needs a person')
      const offered = found(ctx.db.get('players', invitation.linkPlayerId), 'Player')
      linkTo(ctx, person, offered, input.take ?? [], 'invitation')
      const linked = found(ctx.db.get('players', offered.id), 'Player')
      if (linked.standing?.kind !== 'member') {
        playerForPerson(ctx, invitation.groupId, person.id, {
          id: linked.id,
          membership: invitedMembership(ctx, invitation, linked.id),
        })
      }
      ctx.db.put('groupInvitations', { ...invitation, status: 'accepted', closedAt: ctx.now })
      return
    }
    /* They may have come in another way meanwhile, by a link for one. */
    if (input.accept && standingOf(ctx, invitation.groupId, actor) === 'outsider') {
      /* Checked again: the id was free when they were asked, and a caller may have taken it since. */
      const id = playerIdFor(invitation.membershipId, undefined)
      playerForPerson(ctx, invitation.groupId, actor, {
        id,
        membership: invitedMembership(ctx, invitation, id),
      })
    }
    ctx.db.put('groupInvitations', {
      ...invitation,
      status: input.accept ? 'accepted' : 'declined',
      closedAt: ctx.now,
    })
  },
  withdrawGroupInvitation(ctx, input) {
    const invitation = found(ctx.db.get('groupInvitations', input.invitationId), 'Invitation')
    allow(ctx, invitation.groupId, 'roster.edit')
    if (invitation.status !== 'pending')
      refuse('conflict', 'This invitation is closed', { id: 'closed', subject: 'invitation' })
    ctx.db.put('groupInvitations', { ...invitation, status: 'withdrawn', closedAt: ctx.now })
  },
} satisfies Handlers
