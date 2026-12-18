import { sameApplicant, storeCall } from '../call-applications'
/* What the handlers of more than one area use (C22.8 step 8), moved from `backend.ts` as it was. */
import {
  type Action,
  actionsChecked,
  type ApiErrorCode,
  type Reason,
  type Attendance,
  calendarDay,
  can,
  championshipOf,
  type CommandData,
  type CommandName,
  commandPermissions,
  type Competition,
  type CompetitionId,
  competitionPlaces,
  competitionPlayers,
  type CourtId,
  courtSplit,
  defaultLedgerSettings,
  defaultTimeZone,
  effectiveEntries,
  type GroupId,
  groupTimeZone,
  holdsCourt,
  identityIsPersons,
  type Instant,
  isPlayed,
  type LedgerEntryId,
  LocalDate,
  type Match,
  type MatchEvent,
  type MatchEventId,
  type MatchId,
  type MatchPlace,
  type MatchPlan,
  type MediaFileId,
  MediaImageType,
  type Membership,
  type MembershipId,
  participantsOf,
  placeList,
  type Player,
  type PlayerCall,
  type PlayerId,
  PlayerLink,
  PlayerLinkId,
  readdressed,
  type ResourceName,
  rosterOf,
  type Session,
  type SessionId,
  slugProblem,
  type SlugsInUse,
  slugsInUseOf,
  spotsLeft,
  squadOf,
  type Standing,
  standingEntriesFor,
  storedBilling,
  type TeamChange,
  type TeamId,
  teamRoster,
  type VenueId,
  type VenueUse,
} from '@repo/domain'
import { type Db } from '../db'
import { type Facts } from '../facts'
import { memoryFacts } from '../memory-facts'
import { memoryProbes } from '../memory-probes'
import {
  membershipById,
  newMemberPlayer,
  ownPlayerIn,
  personOf,
  playerIdFor,
} from '../person-player'
import { type BookingTarget, type Probes } from '../probes'
import { type ScopeGuardOptions } from '../scope-guard'
import {
  type Actor,
  membershipsOf,
  namedOutside,
  playerIn,
  playersOf,
  standingIn,
} from '../standing'

export class Refusal extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
    /** Why, for a conflict (C30.8): what the screen says and whether reloading helps. */
    readonly reason?: Reason,
  ) {
    super(message)
  }
}

/**
 * Refuses the command: nothing it did is kept. The English `message` is for
 * logs and agents; a conflict always says why (C30.8), for the person.
 */
export function refuse(code: 'conflict', message: string, reason: Reason): never
export function refuse(
  code: Exclude<ApiErrorCode, 'conflict'>,
  message: string,
  reason?: Reason,
): never
export function refuse(code: ApiErrorCode, message: string, reason?: Reason): never {
  throw new Refusal(code, message, reason)
}

export type Context = {
  db: Db
  /**
   * Who acts (`standing.ts`): a Person once their account is one (P2), else
   * today's player; `undefined` for nobody. In the prototype, from a header
   * the client sets (no real authentication). Inside a group the rows record
   * their Player there (`allow`, `actingIn`), never this.
   */
  actor: Actor | undefined
  now: Instant
  newId: () => string
  /**
   * Whether checks that only a provider can make are simulated here: identity
   * verification passes at once and a payer confirms their own Pix. The
   * prototype only; the real API refuses them (`simulated`).
   */
  simulatedChecks: boolean
  /**
   * Whether this backend mints a person's code itself (`setPersonCode`),
   * from an id it mints, ignoring the one sent: the API, so nobody chooses
   * a code. Off, the prototype takes the device's.
   */
  mintsCodes?: boolean
  /** The areas open here (`OpenAreas`); a command of a closed one is refused with `unavailable`. */
  open: OpenAreas
  /** The command being run, whose entry in `commandPermissions` bounds what `allow` may check. */
  command?: CommandName
  /** Watch the command's reads against its entry in `commandScopes` (`@repo/rules` `guardStore`). Absent: not watched. */
  guard?: ScopeGuardOptions
  /** The questions about the whole store (`@repo/rules` `Probes`). Absent: answered from `db` (`probesOf`). */
  probes?: Probes
  /** What a command asks by name (decision 15): watched by the guard during `run`. */
  facts?: Facts
}

/** The context's facts: those of the run, or answered from its store. */
export function factsOf(ctx: Context): Facts {
  return ctx.facts ?? memoryFacts(ctx.db)
}

/** The context's probes: those of the run, or answered from its store. */
export function probesOf(ctx: Context): Probes {
  return ctx.probes ?? memoryProbes(ctx.db)
}

/**
 * Areas the prototype shows but production cannot honour yet (C23.7, C24.11):
 * the web app hides each one in a real build (`apps/web/src/lib/unfinished.ts`)
 * and the API refuses its commands until it is opened there too.
 */
export type OpenAreas = {
  /** Holding a court: asking for a booking and confirming one. Giving one up is always open. */
  bookings: boolean
  /**
   * Forgetting a guest (`forgetPlayer`, C27.14): open with the erasures, whose
   * daily run finishes it (the log and the face's bytes). A forget the run
   * never finishes would leave both behind.
   */
  erasures: boolean
  /**
   * Counting each ranked vote with the organizers its group had when it
   * closed (decision 68, C27.24): the groups' log of organizers
   * (`noteOrganizers`) and a closed vote's `voices`, row shape 14, written
   * only once the build writes that shape. Shut, nothing of it is written and
   * every vote counts with two voices (`voicesAt` with no line).
   */
  voiceCount: boolean
}

export type Handler<Name extends CommandName> = (ctx: Context, input: CommandData<Name>) => void

export function found<T>(value: T | undefined, what: string): T {
  return value ?? refuse('notFound', `${what} not found`)
}

export function signedIn(ctx: Context): Actor {
  return ctx.actor ?? refuse('unauthenticated', 'This action needs a signed-in player')
}

/**
 * The signed-in actor as a row outside any group names them (the design's
 * Appendix B: a venue's maker, a club's manager, a booking's asker, an
 * availability, a call's applicant, their own profile): their Person. Those
 * fields stay typed as player ids until P2 re-types them; for every account
 * of today the value is the same.
 */
export function personActing(ctx: Context): PlayerId {
  return namedOutside(signedIn(ctx))
}

/** The signed-in actor's Player in a championship's group, or their Person when no group runs it. */
export function actingInCompetition(ctx: Context, competitionId: CompetitionId): PlayerId {
  const groupId = found(ctx.db.get('competitions', competitionId), 'Competition').groupId
  return groupId === undefined ? personActing(ctx) : actingIn(ctx, groupId)
}

/** The signed-in actor's Player in a group: who that group's rows record as them. */
export function actingIn(ctx: Context, groupId: GroupId): PlayerId {
  const actor = signedIn(ctx)
  const player = playerIn(ctx.db, groupId, actor)
  /*
   * This build writes today's shape, whose rows in a group name a stored
   * Player. A Person (P2's shape, read back after a rollback) whose id is no
   * Player's has nothing to be named by there: refused, never written as the
   * Person (docs/design/person-player.md, P1).
   */
  refuseUnwritable(ctx, player)
  /* A Player of P2's shape is the actor only in its own group. */
  const group = ctx.db.get('players', player)?.groupId
  if (group !== undefined && group !== groupId) refuse('notFound', 'Player not found')
  return player
}

export function standingOf(ctx: Context, groupId: GroupId, actor: Actor | undefined): Standing {
  return standingIn(ctx.db, groupId, actor)
}

/** Refuse unless the actor may perform `action` in the group. Answers with their Player there. */
export function allow(ctx: Context, groupId: GroupId, action: Action): PlayerId {
  /* The map in `@repo/domain` says what each command checks; a handler that strays from it is a bug, not a refusal. */
  if (
    ctx.command !== undefined &&
    !actionsChecked(commandPermissions[ctx.command]).includes(action)
  ) {
    throw new Error(
      `${ctx.command} checks ${action}, which its entry in commandPermissions does not name`,
    )
  }
  const actor = signedIn(ctx)
  if (!can(standingOf(ctx, groupId, actor), action)) {
    refuse('forbidden', `Not allowed: ${action}`)
  }
  return actingIn(ctx, groupId)
}

/** The group whose admins may operate a match: the session's, or the competition's. */
export function allowMatch(ctx: Context, match: Match): PlayerId {
  if (match.context.kind === 'session') {
    const session = found(ctx.db.get('sessions', match.context.sessionId), 'Session')
    return allow(ctx, session.groupId, 'board.operate')
  }
  const competition = found(ctx.db.get('competitions', match.context.competitionId), 'Competition')
  if (competition.groupId === undefined) refuse('forbidden', 'This competition has no organizer')
  return allow(ctx, competition.groupId, 'competition.manage')
}

/** The facts an entry policy can ask about one person in one group. */
export function trustProfile(ctx: Context, groupId: GroupId, playerId: PlayerId) {
  return factsOf(ctx).trustProfile(groupId, found(ctx.db.get('players', playerId), 'Player'))
}

/**
 * Who came and had a place: the waiting list pays nothing, as the screens that
 * ask for the money count only the confirmed.
 */
export function presentAt(ctx: Context, session: Session): Attendance[] {
  const rows = ctx.db.rows('attendances').filter((row) => row.sessionId === session.id)
  return rosterOf(session.capacity, rows).confirmed.filter((row) => row.present !== false)
}

/**
 * An id the caller made for a new row: one in use would write over that row,
 * of this group or another (C23.12). A resent command never gets here, as its
 * command id is acknowledged before any handler runs.
 */
export function refuseTakenId(ctx: Context, resource: ResourceName, id: string): void {
  if (ctx.db.get(resource, id) !== undefined) {
    refuse('conflict', 'This id is taken', { id: 'alreadySaved' })
  }
}

/**
 * The session's court price as an expense paid by the pot, an equal part for
 * each one present in the order they answered: members billed monthly and a
 * hired goalkeeper leave theirs to the pot (`courtSplit`). With nobody left to
 * charge the pot carries all of it. Says why when it records nothing: no
 * price, already recorded, or nobody there.
 */
export function recordCourt(
  ctx: Context,
  session: Session,
  actor: PlayerId,
  entryId: LedgerEntryId,
): 'recorded' | 'free' | 'already' | 'nobody' {
  if (session.courtCost <= 0) return 'free'
  const already = effectiveEntries(groupLedger(ctx, session.groupId)).some(
    (entry) =>
      entry.kind === 'expense' && entry.category === 'court' && entry.sessionId === session.id,
  )
  if (already) return 'already'
  const present = presentAt(ctx, session)
  if (present.length === 0) return 'nobody'
  /* Checked only when it would be written: a day with nothing to split ignores the id. */
  refuseTakenId(ctx, 'ledger', entryId)
  const members = new Map(
    membershipsOf(ctx.db)
      .filter((row) => row.groupId === session.groupId)
      .map((row) => [row.playerId, row]),
  )
  const split = courtSplit(
    session.courtCost,
    present.map((row) => row.playerId),
    (playerId) => members.get(playerId),
  )
  ctx.db.put('ledger', {
    id: entryId,
    groupId: session.groupId,
    at: ctx.now,
    recordedBy: actor,
    kind: 'expense',
    category: 'court',
    amount: session.courtCost,
    paidBy: 'pot',
    /* The court is paid on the day the pelada was, on the group's own clock. */
    date: LocalDate.parse(
      calendarDay(
        Date.parse(session.startsAt),
        groupTimeZone(ctx.db.get('groups', session.groupId)),
      ),
    ),
    /* Equal parts as long as nobody's part went to the pot. */
    method: split.pot > 0 ? 'amounts' : 'equal',
    shares: split.shares,
    sessionId: session.id,
    attachments: [],
  })
  return 'recorded'
}

export function groupLedger(ctx: Context, groupId: GroupId) {
  return ctx.db.rows('ledger').filter((entry) => entry.groupId === groupId)
}

export function eventBase(
  ctx: Context,
  input: { eventId: MatchEventId; matchId: MatchId; at: Instant; seq: number },
) {
  const match = found(ctx.db.get('matches', input.matchId), 'Match')
  const recordedBy = allowMatch(ctx, match)
  if (match.status === 'discarded')
    refuse('conflict', 'This match was discarded', { id: 'gone', subject: 'match' })
  if (ctx.db.get('matchEvents', input.eventId))
    refuse('conflict', 'This event id is taken', { id: 'alreadySaved' })
  return {
    match,
    base: {
      id: input.eventId,
      matchId: input.matchId,
      at: input.at,
      seq: input.seq,
      recordedBy,
      source: 'admin' as const,
      status: 'official' as const,
    },
  }
}

/** Who played each side, and who was at the session to witness it. */
export function playedIn(ctx: Context, match: Match) {
  const events = ctx.db.rows('matchEvents').filter((event) => event.matchId === match.id)
  const { context } = match
  if (context.kind === 'competition') {
    const competition = ctx.db.get('competitions', context.competitionId)
    const rosters = new Map<TeamId, readonly PlayerId[]>(
      competition?.teams.map((team) => [team.id, teamRoster(team)]),
    )
    return { played: participantsOf(match, events, rosters), atSession: [] }
  }
  return {
    played: participantsOf(match, events),
    atSession: ctx.db
      .rows('attendances')
      .filter(
        (row) =>
          row.sessionId === context.sessionId && row.answer === 'in' && row.present !== false,
      )
      .map((row) => row.playerId),
  }
}

/** Refuse anyone who is neither in the group nor in the session. */
export function mayPlay(ctx: Context, session: Session, playerIds: readonly PlayerId[]): void {
  const known = new Set<PlayerId>()
  for (const row of membershipsOf(ctx.db)) {
    if (row.groupId === session.groupId) known.add(row.playerId)
  }
  for (const row of ctx.db.rows('attendances')) {
    /* Someone accepted from an open call plays without being a member. */
    if (row.sessionId === session.id) known.add(row.playerId)
  }
  /* A player who left the group still stands in the lineups they already had. */
  for (const team of ctx.db.rows('teams')) {
    if (team.sessionId !== session.id) continue
    for (const id of squadOf(team.lineup)) known.add(id)
  }
  for (const id of session.keepers ?? []) known.add(id)
  if (playerIds.some((id) => !known.has(id))) refuse('invalid', 'Not a player of this session')
}

export function checkPlace(ctx: Context, venueId: VenueId, courtId: CourtId | undefined): void {
  const venue = found(ctx.db.get('venues', venueId), 'Venue')
  if (courtId !== undefined && !venue.courts.some((court) => court.id === courtId)) {
    refuse('invalid', 'Not a court of this venue')
  }
}

/** Every venue and court listed exists, and each court is of its venue. */
export function checkUses(ctx: Context, uses: readonly VenueUse[]): void {
  for (const use of uses) {
    const venue = found(ctx.db.get('venues', use.venueId), 'Venue')
    if (use.courtIds.some((id) => !venue.courts.some((court) => court.id === id))) {
      refuse('invalid', 'Not a court of this venue')
    }
  }
}

/** A match's place is one of the places in use: a listed venue, and a court in use there. */
export function checkInPlaces(
  ctx: Context,
  places: Parameters<typeof placeList>[0],
  place: MatchPlace,
): void {
  checkPlace(ctx, place.venueId, place.courtId)
  const use = placeList(places).find((row) => row.venueId === place.venueId)
  if (use === undefined) refuse('invalid', 'Not a place of this session')
  if (
    place.courtId !== undefined &&
    use.courtIds.length > 0 &&
    !use.courtIds.includes(place.courtId)
  ) {
    refuse('invalid', 'Not a court in use')
  }
}

/** Everything a championship's projections read. */
export function championshipData(ctx: Context, competition: Competition) {
  const own = competitionMatches(ctx, competition.id)
  const ids = new Set(own.map((match) => match.id))
  const events = new Map<MatchId, MatchEvent[]>()
  for (const event of ctx.db.rows('matchEvents')) {
    if (!ids.has(event.matchId)) continue
    events.set(event.matchId, [...(events.get(event.matchId) ?? []), event])
  }
  const rulings = ctx.db.rows('rulings').filter((row) => row.competitionId === competition.id)
  return { own, events, rulings, view: championshipOf(competition, own, events, rulings) }
}

/** What decides whether teams may join or leave now. */
export function joinState(ctx: Context, competition: Competition) {
  const { view } = championshipData(ctx, competition)
  return { firstStageComplete: view.stages[0]?.complete ?? false, now: ctx.now }
}

/**
 * Ids the caller made for a new person or a new place in a group: one in use
 * would overwrite someone (a profile with an account, another group's
 * member), and so would a removed membership's, which `restoreMember` puts
 * back as it was over whatever took its id.
 */
export function refuseTakenIds(
  ctx: Context,
  ids: { playerId?: PlayerId; membershipId?: MembershipId },
): void {
  /* A Person's id is taken for a Player too: the two are told apart by the field, never the value. */
  const player =
    ids.playerId !== undefined &&
    (ctx.db.get('players', ids.playerId) !== undefined ||
      ctx.db.get('people', ids.playerId) !== undefined)
  const membership =
    ids.membershipId !== undefined &&
    (membershipById(ctx.db, ids.membershipId) !== undefined ||
      ctx.db.rows('players').some((row) => row.membershipId === ids.membershipId))
  if (player || membership) refuse('conflict', 'This id is taken', { id: 'alreadySaved' })
}

/**
 * Whether a Player is someone's: linked to a Person, or holding one aside
 * while their erasure waits (`requestErasure`). Such a Player reads as a
 * guest's, but it is not offered, claimed, joined or renamed as one: a cancel
 * gives it back to its person as it was.
 */
export function taken(player: Player): boolean {
  return identityIsPersons(player)
}

/** One line of a group's log of links, by the command that made the change (`player-link.ts`). */
type LinkLine = PlayerLink extends infer Line
  ? Line extends PlayerLink
    ? Omit<Line, 'id' | 'at'>
    : never
  : never

export function logLink(ctx: Context, line: LinkLine): void {
  ctx.db.put(
    'playerLinks',
    PlayerLink.parse({ ...line, id: PlayerLinkId.parse(ctx.newId()), at: ctx.now }),
  )
}

/**
 * The actor's Player in a group, made when they have none (a Person coming
 * in by a call, a championship, an invitation or a link): a visitor, or a
 * member when `membership` is given, in which case a Player of theirs that
 * left or visited becomes a member again (design section 3.4: the same
 * Player). An actor with no Person is refused: every account is one from
 * P3b (`auth_user.person_id`).
 */
export function playerForPerson(
  ctx: Context,
  groupId: GroupId,
  actorId: string,
  make: { id: PlayerId; membership?: Membership },
): PlayerId {
  const person = ctx.db.get('people', actorId)
  function member(playerId: string): boolean {
    return membershipsOf(ctx.db).some((row) => row.groupId === groupId && row.playerId === playerId)
  }
  if (person === undefined) refuse('forbidden', 'This needs a person')
  const own = ownPlayerIn(ctx.db, groupId, person.id)
  if (own !== undefined) {
    if (make.membership === undefined || member(own.id)) return own.id
    const membership = { ...make.membership, playerId: own.id, attributes: own.attributes ?? {} }
    ctx.db.put('players', {
      ...own,
      membershipId: own.membershipId ?? membership.id,
      standing: {
        kind: 'member',
        role: membership.role,
        billing: membership.billing,
        ...(membership.invitedBy === undefined ? {} : { invitedBy: membership.invitedBy }),
        joinedAt: membership.joinedAt,
      },
      attributes: membership.attributes,
    })
    return own.id
  }
  refuseTakenIds(ctx, {
    playerId: make.id,
    ...(make.membership === undefined ? {} : { membershipId: make.membership.id }),
  })
  const player: Player =
    make.membership === undefined
      ? {
          id: make.id,
          firstName: person.firstName,
          ...(person.lastName === undefined ? {} : { lastName: person.lastName }),
          ageBand: person.ageBand === 'teen' ? 'teen' : 'adult',
          groupId,
          personId: person.id,
          linkedAt: ctx.now,
          standing: { kind: 'visitor' },
        }
      : newMemberPlayer({
          id: make.id,
          groupId,
          membership: { ...make.membership, playerId: make.id },
          person,
          at: ctx.now,
        })
  ctx.db.put('players', player)
  return make.id
}

/**
 * Refuse a party this build cannot write into a group: a Person (P2's shape,
 * read back after a rollback), whose rows in a group would name a Player it
 * does not have here. Today's rows name a stored Player (`memberships` and
 * `attendances` hold a foreign key to it).
 */
function refuseUnwritable(ctx: Context, playerId: PlayerId): void {
  if (ctx.db.get('players', playerId) === undefined) refuse('notFound', 'Player not found')
}

/**
 * A team's new picture must be an image the team's group keeps. One it already
 * had is not checked again, so putting it back is never refused.
 */
export function teamAvatar(ctx: Context, groupId: GroupId | undefined, change: TeamChange): void {
  const avatar = change.after?.avatar
  if (avatar === undefined || avatar === change.before?.avatar) return
  if (groupId === undefined) refuse('invalid', 'A team without a group has no picture')
  groupPicture(ctx, groupId, avatar)
}

/** A picture set on a group or one of its teams must be an image that group keeps. */
export function groupPicture(ctx: Context, groupId: GroupId, avatar: MediaFileId): void {
  const file = found(ctx.db.get('mediaFiles', avatar), 'Picture')
  if (file.owner.kind !== 'group' || file.owner.groupId !== groupId) {
    refuse('invalid', 'A picture of another group')
  }
  if (!MediaImageType.safeParse(file.contentType).success) refuse('invalid', 'Not a picture')
}

/**
 * Give up a request or a place booked through a call: the application is
 * withdrawn, the spot opens again and a booked attendance becomes an "out".
 */
export function release(ctx: Context, call: PlayerCall, playerId: PlayerId): void {
  const applications = call.applications.map((row) =>
    sameApplicant(ctx.db, row.playerId, playerId)
      ? { ...row, status: 'withdrawn' as const, at: ctx.now }
      : row,
  )
  /* A filled call opens again only if this freed a spot: withdrawing a request frees none. */
  const reopens = call.status === 'filled' && spotsLeft({ spots: call.spots, applications }) > 0
  storeCall(ctx.db, { ...call, applications, status: reopens ? 'open' : call.status })
  if (call.kind !== 'session') return
  /* The day names the applicant's Player in the group (a visitor), or, before P2, them. */
  const theirs = playersOf(ctx.db, playerId)
  const attendance = ctx.db
    .rows('attendances')
    .find((row) => row.sessionId === call.sessionId && theirs.has(row.playerId))
  if (attendance?.booked !== call.id) return
  /* Written whole without `booked`: the place is given up, not kept. */
  ctx.db.put('attendances', {
    id: attendance.id,
    sessionId: attendance.sessionId,
    playerId: attendance.playerId,
    answer: 'out',
    answeredAt: ctx.now,
    present: attendance.present,
  })
}

/** Money is never deleted with what it was for: it is reversed in the caixa first. */
export function refuseStandingMoney(
  ctx: Context,
  groupId: GroupId,
  target: { sessionId: SessionId } | { competitionId: CompetitionId },
): void {
  if (standingEntriesFor(groupLedger(ctx, groupId), target).length > 0) {
    refuse('conflict', 'Its caixa entries still count: reverse them first', { id: 'moneyFirst' })
  }
}

/**
 * Courts held for what will not happen are given back. A booking is the
 * venue's, outside any group: who cancelled it is the Person, never a group's Player.
 */
export function releaseCourts(ctx: Context, target: BookingTarget): void {
  const actor = personActing(ctx)
  for (const booking of probesOf(ctx).bookingsFor(target)) {
    if (holdsCourt(booking)) {
      ctx.db.put('bookings', {
        ...booking,
        status: 'cancelled',
        decidedBy: actor,
        decidedAt: ctx.now,
      })
    }
  }
}

/** Whether a game has happened: finished, live, or decided by W.O. */
export function played(ctx: Context, match: Match): boolean {
  return isPlayed(
    match,
    ctx.db.rows('matchEvents').filter((event) => event.matchId === match.id),
  )
}

/**
 * Every address in use and every id of a championship or a pelada, but those of `owner`
 * (`address.ts`). Deleted ones count too: their addresses and ids may come back with them.
 */
function slugsInUse(ctx: Context, slug: string, owner: string): SlugsInUse {
  const users = probesOf(ctx).addressUsers(slug.toLowerCase())
  return slugsInUseOf([...users.competitions, ...users.sessions], owner)
}

/** `slug` as `owner`'s address, or a refusal naming what is wrong with it. */
export function checkedSlug<Slug extends string>(ctx: Context, slug: Slug, owner: string): Slug {
  switch (slugProblem(slug, slugsInUse(ctx, slug, owner))) {
    case undefined:
      return slug
    case 'shape':
      return refuse('invalid', 'An address has lowercase letters, digits and hyphens')
    case 'reserved':
      return refuse('invalid', 'This address is reserved')
    case 'idShaped':
      return refuse('invalid', 'An address cannot look like an id')
    case 'taken':
      return refuse('conflict', 'This address is taken', { id: 'inUse' })
  }
}

/** A new championship or pelada cannot take an id that is someone's address: the id would win. */
export function refuseIdThatIsAnAddress(ctx: Context, id: string): void {
  const lower = id.toLowerCase()
  const users = probesOf(ctx).addressUsers(lower)
  const rows = [...users.competitions, ...users.sessions]
  const named = rows.some((row) => row.slug === lower || row.formerSlugs?.includes(lower) === true)
  if (named) refuse('conflict', 'This id is an address in use', { id: 'inUse' })
}

/** The row after it chooses `slug`: the address it leaves joins its former ones (`readdressed`). */
export function withAddresses<Row extends Competition | Session>(
  row: Row,
  slug: string | null,
): Row {
  const after = readdressed(row, slug)
  const next: Row = { ...row }
  delete next.slug
  delete next.formerSlugs
  if (after.slug !== undefined) next.slug = after.slug
  if (after.formerSlugs.length > 0) next.formerSlugs = after.formerSlugs
  return next
}

/**
 * A new group with the signed-in person as its organizer: `createGroup`, and
 * the group a championship of no group gets (`createCompetition`'s `newGroup`).
 */
export function foundGroup(
  ctx: Context,
  input: Omit<CommandData<'createGroup'>, 'slots'> & {
    slots?: CommandData<'createGroup'>['slots']
    timeZone?: string
  },
): void {
  const { membershipId, playerId, groupId, icon, colour, timeZone, ...group } = input
  if (ctx.db.get('groups', groupId))
    refuse('conflict', 'This group id is taken', { id: 'alreadySaved' })
  const person = personOf(ctx.db, signedIn(ctx))
  if (person === undefined) refuse('forbidden', 'This needs a person')
  const founder = playerIdFor(membershipId, playerId)
  refuseTakenIds(ctx, { membershipId, playerId: founder })
  ctx.db.put('groups', {
    ...group,
    ...(icon === undefined ? {} : { icon }),
    ...(colour === undefined ? {} : { colour }),
    id: groupId,
    entryPolicy: { kind: 'open' },
    ledger: defaultLedgerSettings,
    timeZone: timeZone ?? defaultTimeZone,
    createdAt: ctx.now,
  })
  const membership: Membership = {
    id: membershipId,
    groupId,
    playerId: founder,
    role: 'admin',
    /* Organizing is not paying monthly: how the creator pays is theirs to mark. */
    billing: storedBilling('unset'),
    attributes: {},
    joinedAt: ctx.now,
  }
  ctx.db.put('players', newMemberPlayer({ id: founder, groupId, membership, person, at: ctx.now }))
}

export function competitionMatches(ctx: Context, competitionId: CompetitionId): Match[] {
  return ctx.db
    .rows('matches')
    .filter(
      (match) =>
        match.context.kind === 'competition' && match.context.competitionId === competitionId,
    )
}

/** Refuse a plan whose teams or court are not the competition's. */
export function planFits(ctx: Context, competition: Competition, plan: MatchPlan): void {
  const ids = new Set(competition.teams.map((team) => team.id))
  if (!ids.has(plan.homeTeamId) || !ids.has(plan.awayTeamId)) {
    refuse('invalid', 'Not a team of this competition')
  }
  if (plan.refereeId !== null && !competition.referees.some((row) => row.id === plan.refereeId)) {
    refuse('invalid', 'Not a referee of this competition')
  }
  reinforcementsFit(ctx, competition, plan)
  if (plan.courtId === null) return
  if (!competitionCourts(ctx, competition).has(plan.courtId)) {
    refuse('invalid', 'Not a court of this venue')
  }
}

/**
 * Refuse reforcos one game cannot have: someone on the other team's roster or
 * asked for both sides, or nobody the championship knows (its players, or
 * the group's when it has one).
 */
function reinforcementsFit(ctx: Context, competition: Competition, plan: MatchPlan): void {
  const asked = plan.reinforcements
  if (asked === undefined) return
  const rosters = new Map(competition.teams.map((team) => [team.id, teamRoster(team)]))
  const home = rosters.get(plan.homeTeamId) ?? []
  const away = rosters.get(plan.awayTeamId) ?? []
  if (asked.home.some((id) => away.includes(id) || asked.away.includes(id))) {
    refuse('invalid', 'A player cannot be on both sides')
  }
  if (asked.away.some((id) => home.includes(id))) {
    refuse('invalid', 'A player cannot be on both sides')
  }
  mayPlayFor(ctx, competition, [...asked.home, ...asked.away])
}

/** Refuse anyone a championship does not know: signed up, on a roster, or of its group. */
export function mayPlayFor(
  ctx: Context,
  competition: Competition,
  playerIds: readonly PlayerId[],
): void {
  const known = new Set<PlayerId>(competitionPlayers(competition))
  if (competition.groupId !== undefined) {
    for (const row of membershipsOf(ctx.db)) {
      if (row.groupId === competition.groupId) known.add(row.playerId)
    }
  }
  if (playerIds.some((id) => !known.has(id))) refuse('invalid', 'Not a player of this competition')
}

/** Every court the games may use, across the competition's places. */
export function competitionCourts(ctx: Context, competition: Competition): Set<CourtId> {
  return new Set(
    placeList(competitionPlaces(competition)).flatMap((use) => {
      const venue = ctx.db.get('venues', use.venueId)
      if (venue === undefined) return []
      return use.courtIds.length > 0 ? use.courtIds : venue.courts.map((court) => court.id)
    }),
  )
}

/** The handlers of one area, each typed by its command (spread into `handlers` in `backend.ts`). */
export type Handlers = { [Name in CommandName]?: Handler<Name> }
