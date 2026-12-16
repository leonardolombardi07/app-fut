import {
  defaultTimeZone,
  groupTimeZone,
  sameWallClock,
  Moved,
  heardBy,
  knownToFeed,
  publicChannelAt,
  readerChannels,
  sessionMatchOf,
  sessionMatchStarted,
  teamsAfterMix,
  type DayToStart,
  readdressed,
  slugProblem,
  slugsInUseOf,
  type SlugsInUse,
  AttachmentId,
  Player,
  competitionPlaces,
  matchPlaceAt,
  placeList,
  placeOfMatch,
  samePlace,
  sameUses,
  sessionPlaces,
  sessionTimesOf,
  sessionTimingOf,
  timingOfTimes,
  minutesBetween,
  type SessionTiming,
  storedUses,
  type MatchPlace,
  type VenueUse,
  MediaFileId as MediaFileIdSchema,
  MediaFileUpload,
  filesOf,
  isVideoType,
  lineNow,
  maxMediaBytes,
  mayBeTagged,
  mayEditMedia,
  mayEditNote,
  mediaContextOf,
  sameMediaContext,
  spanIsOrdered,
  type Media,
  type MediaContext,
  type MediaFileId,
  type MediaId,
  type MediaMatch,
  type MediaNote,
  type MediaNoteId,
  AttachmentUpload,
  PhotoId,
  PhotoUpload,
  maxPhotoBytes,
  mayHavePhoto,
  CommandEnvelope,
  CommandBatch,
  SubjectsRequest,
  type BatchOutcome,
  type SubjectsAnswer,
  maxAttachmentBytes,
  CompetitionId as CompetitionIdSchema,
  Instant,
  LedgerEntryId,
  LogEntryId,
  defaultSettings,
  defaultLedgerSettings,
  isTableStage,
  abandonmentOf,
  awardBallotRefusal,
  awardVote,
  awardVoting,
  nextSeason,
  noticesSeenKey,
  sameSettings,
  sameStages,
  settingsOf,
  MatchId,
  OpenCallId,
  OverrideId,
  birthDateParts,
  competitionTeamsProblem,
  emptyLineup,
  resizeTeam,
  competitionPlayStarted,
  formatTeamSize,
  matchEdits,
  mayAddTeams,
  mayRemoveTeam,
  planOf,
  samePlan,
  teamRoster,
  competitionPlayers,
  calendarDay,
  datesFrom,
  datesOf,
  gameDateProblem,
  gamesOutside,
  sameDates,
  CompetitionDates,
  can,
  effectiveEntries,
  standingEntriesFor,
  standingOpening,
  ledgerAccess,
  mayEditPool,
  paidCharges,
  poolProblem,
  mayAmend,
  mayRecordExpense,
  mayRecordOpening,
  mayRecordPayment,
  mayClaimPayment,
  mayDecideClaim,
  claimedCharges,
  type PaymentClaim,
  resolveSplit,
  billingOf,
  storedBilling,
  courtSplit,
  supersededIds,
  LocalDate,
  championshipOf,
  claimPermissions,
  claimWitnesses,
  claimsOf,
  commands,
  evaluateEntry,
  inviteState,
  isPlayEvent,
  mayClaim,
  participantsOf,
  rosterOf,
  aboutFacts,
  reviewRefusal,
  type AboutFacts,
  type AwardBallotRefusal,
  type ReviewAbout,
  type ReviewRefusal,
  isPlayed,
  manualStages,
  reconcile,
  uncountedGames,
  standingRulings,
  withdrawalsOf,
  ruleForStanding,
  sameBoardTeam,
  sharedPlayers,
  sideNow,
  gameReadiness,
  mayResetGame,
  resetTargets,
  sideOf,
  competitionTeamOrdinal,
  sideAtKickOff,
  askedReinforcements,
  datedAtStart,
  recordedGoalOf,
  matchTimesOf,
  reinforcementsOf,
  sameNextPlan,
  isEmptyNextPlan,
  draftTeamsAfter,
  namedDraft,
  maxTeamDrafts,
  sameDraftContext,
  type TeamDraft,
  type TeamDraftContext,
  type TeamDraftId,
  type TeamDraftName,
  type BoardTeam,
  type Side,
  sideStart,
  outfieldCount,
  squadOf,
  startersOf,
  tieKey,
  hiredDays,
  availabilityDays,
  availabilityOpen,
  DayPeriod,
  isPlayerCall,
  outsiderProfile,
  spotsLeft,
  takesPrice,
  agreedPrice,
  type Attendance,
  type AttendanceId,
  Centavos,
  GroupName,
  type Membership,
  type MembershipId,
  type OpenCall,
  type PlayerApplication,
  type PlayerCall,
  type TeamApplication,
  type Action,
  actionsChecked,
  commandPermissions,
  scopeOf,
  type CommandPermission,
  ApiError,
  type ApiErrorCode,
  type LedgerAccess,
  type Party,
  type PoolId,
  type CommandData,
  type CommandName,
  type Competition,
  type CompetitionId,
  type CompetitionSettings,
  type CompetitionTeam,
  type LogBody,
  type PlanPart,
  type SettingsPart,
  type Stage,
  type MatchPlan,
  type GroupId,
  type TeamChange,
  MediaImageType,
  type Lineup,
  type Match,
  type MatchEvent,
  type MatchEventId,
  PlayerId,
  type ResourceName,
  type Attributes,
  type Billing,
  type CopiedPart,
  type GroupInvitation,
  type MemberRole,
  Person,
  PersonTrait,
  type Playstyles,
  organizerMayUnlink,
  displayName,
  type PersonId,
  PlayerLink,
  PlayerLinkId,
  type Row,
  type UploadDeclaration,
  type SessionId,
  type Session,
  type Standing,
  type TeamId,
  type TeamSheet,
  type VenueId,
  type CourtId,
  type Venue,
  type VenueChangeId,
  type VenueChangeKind,
  UsualSlots,
  mayEditVenue,
  managesVenue,
  maxRates,
  maxStaff,
  priceOf,
  bookingClash,
  holdsCourt,
  mayCancelBooking,
  spanProblem,
  sameFileOwner,
  type Booking,
  type MediaFileOwner,
  type VenueMedia,
  type VenueMediaId,
  freePaletteEntry,
  maxBoardTeams,
  paletteColours,
  invitationBlock,
  joinWayOf,
  reachOf as personReach,
  isMinorOn,
  playerCodeOfId,
  type PlayerCode,
  deciderOf,
  extraTimeOf,
  shootoutState,
  type ShootoutStyle,
  historyFilterOf,
  isHistoryResource,
  pollClosesAtOnOpen,
  pollTakesVotes,
  erasureDueAt,
  soleOrganizerGroups,
  type ErasureRequest,
  type ErasedUpload,
  namesUpload,
  uploadUsers,
  forgottenName,
  forgottenPlayer,
  nextForgottenNumber,
  identityIsPersons,
  whoSomeoneIs,
  idErased,
} from '@repo/domain'
import {
  admittedProbes,
  declaredFacts,
  guardStore,
  type BookingTarget,
  type Facts,
  type Probes,
  type ScopeGuardOptions,
} from '@repo/rules'
import { noteOrganizers, voicesNow } from './organizers'
import { closeDuePolls, hasDuePolls } from './poll-close'
import { z } from 'zod'
import { processedKey, wasApplied, type Db, type DeletionKind } from './db'
import { isHidden, keyedHidden, namesHidden, visibleRows } from './deletions'
import { memoryFacts } from './memory-facts'
import { memoryProbes } from './memory-probes'
import { answerQuery, type QueryResponse } from './queries'
import {
  answerQueryBySubject,
  contentTagged,
  isTaggedQuery,
  type TaggedQueryResponse,
} from './query-subjects'
import {
  actorFrom,
  departuresOf,
  asksActor,
  isActor,
  inCharge,
  membershipsOf,
  namedOutside,
  playerIn,
  playersOf,
  readerOf,
  standingIn,
  type Actor,
} from './standing'
import {
  departureOf,
  endMembership,
  membershipById,
  newMemberPlayer,
  ownPlayerIn,
  personAsPlayer,
  personOf,
  personFrom,
  recordOfLinked,
  playerIdFor,
  putMembership,
  restoreDeparture,
  identityTraits,
  playingTraits,
  sameId,
  shownPlayer,
  without,
} from './person-player'
import { meetOnADay, repointGroup } from './repoint'
import { shownPosition, withStoredOverall, writtenAttributes } from './stored-overall'
import {
  answerHistoryPage,
  answerSubjects,
  lookupIn,
  mockSubjectReader,
  mockSubjectSource,
  recordingDb,
  wroteFor,
  type SubjectLog,
  type WroteUncut,
} from './subjects'

/*
 * The mock server's behaviour: reads and commands over the store. Its input
 * validation, command authorization (`can()`), entry policy and idempotency
 * are what a real API must have, with rule logic from @repo/domain. Its
 * storage, authentication and read scoping are crude and NOT a reference:
 * docs/architecture.md section 10, "What the mock fakes", lists what the real
 * API must do instead.
 */

const day = 24 * 60 * 60 * 1000

class Refusal extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
  ) {
    super(message)
  }
}

function refuse(code: ApiErrorCode, message: string): never {
  throw new Refusal(code, message)
}

type Context = {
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
function factsOf(ctx: Context): Facts {
  return ctx.facts ?? memoryFacts(ctx.db)
}

/** The context's probes: those of the run, or answered from its store. */
function probesOf(ctx: Context): Probes {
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

type Handler<Name extends CommandName> = (ctx: Context, input: CommandData<Name>) => void

/**
 * A day with this start and duration. The previous release's four times go:
 * the pair is the only word on when it is (architecture.md 18).
 */
function withTiming(session: Session, timing: SessionTiming): Session {
  const next: Session = { ...session, startsAt: timing.startsAt }
  delete next.endsAt
  delete next.startedAt
  delete next.endedAt
  delete next.durationMinutes
  if (timing.durationMinutes !== null) next.durationMinutes = timing.durationMinutes
  return next
}

function found<T>(value: T | undefined, what: string): T {
  return value ?? refuse('notFound', `${what} not found`)
}

function signedIn(ctx: Context): Actor {
  return ctx.actor ?? refuse('unauthenticated', 'This action needs a signed-in player')
}

/**
 * The signed-in actor as a row outside any group names them (the design's
 * Appendix B: a venue's maker, a club's manager, a booking's asker, an
 * availability, a call's applicant, their own profile): their Person. Those
 * fields stay typed as player ids until P2 re-types them; for every account
 * of today the value is the same.
 */
function personActing(ctx: Context): PlayerId {
  return namedOutside(signedIn(ctx))
}

/** The group a match is played in: its pelada's, or its championship's (none for an open one). */
function groupOfMatch(ctx: Context, match: Match): GroupId | undefined {
  return match.context.kind === 'session'
    ? found(ctx.db.get('sessions', match.context.sessionId), 'Session').groupId
    : found(ctx.db.get('competitions', match.context.competitionId), 'Competition').groupId
}

/** The signed-in actor's Player where a match is played, or their Person when no group runs it. */
function actingInMatch(ctx: Context, match: Match): PlayerId {
  const groupId = groupOfMatch(ctx, match)
  return groupId === undefined ? personActing(ctx) : actingIn(ctx, groupId)
}

/** The signed-in actor's Player in a championship's group, or their Person when no group runs it. */
function actingInCompetition(ctx: Context, competitionId: CompetitionId): PlayerId {
  const groupId = found(ctx.db.get('competitions', competitionId), 'Competition').groupId
  return groupId === undefined ? personActing(ctx) : actingIn(ctx, groupId)
}

/** The signed-in actor's Player in a group: who that group's rows record as them. */
function actingIn(ctx: Context, groupId: GroupId): PlayerId {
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

function standingOf(ctx: Context, groupId: GroupId, actor: Actor | undefined): Standing {
  return standingIn(ctx.db, groupId, actor)
}

/** Refuse unless the actor may perform `action` in the group. Answers with their Player there. */
function allow(ctx: Context, groupId: GroupId, action: Action): PlayerId {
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

/** The group whose admins may operate a match: the session's, or the competition's. */
function allowMatch(ctx: Context, match: Match): PlayerId {
  if (match.context.kind === 'session') {
    const session = found(ctx.db.get('sessions', match.context.sessionId), 'Session')
    return allow(ctx, session.groupId, 'board.operate')
  }
  const competition = found(ctx.db.get('competitions', match.context.competitionId), 'Competition')
  if (competition.groupId === undefined) refuse('forbidden', 'This competition has no organizer')
  return allow(ctx, competition.groupId, 'competition.manage')
}

/** Who was at a session: present, or on the pitch in one of its finished matches. */
/**
 * Whether the signed-in actor may vote in a day's polls: a member of its
 * group, or someone whose day it is from outside (`hiredDays`: hired to play
 * it, a keeper only where the group opens the day), as who may read them
 * (the owner, 2026-12-11).
 */
function votesOnDay(ctx: Context, session: Session): boolean {
  const actor = signedIn(ctx)
  if (standingOf(ctx, session.groupId, actor) !== 'outsider') return true
  /*
   * `readerOf(db, actor).days.has(session.id)`, asked of this day alone ([k]):
   * only a call for this day can hire for it, and it sits in the day's group.
   */
  const hidden = keyedHidden(ctx.db)
  const calls = ctx.db
    .rows('openCalls')
    .filter(
      (call) =>
        call.kind === 'session' &&
        call.sessionId === session.id &&
        !isHidden('openCalls', call, hidden),
    )
  const groups = [...new Set(calls.map((call) => call.groupId))].flatMap((id) => {
    const group = ctx.db.get('groups', id)
    return group === undefined || isHidden('groups', group, hidden) ? [] : [group]
  })
  const selves = new Set<string>(playersOf(ctx.db, actor))
  selves.add(actor)
  return hiredDays({ selves, calls, groups }).has(session.id)
}

function whoWasThere(ctx: Context, sessionId: SessionId): Set<PlayerId> {
  const there = new Set<PlayerId>(
    ctx.db
      .rows('attendances')
      .filter((row) => row.sessionId === sessionId && row.answer === 'in' && row.present !== false)
      .map((row) => row.playerId),
  )
  for (const match of ctx.db.rows('matches')) {
    if (match.context.kind !== 'session' || match.context.sessionId !== sessionId) continue
    if (match.status !== 'finished') continue
    const { played } = playedIn(ctx, match)
    for (const playerId of [...played.home, ...played.away]) there.add(playerId)
  }
  return there
}

/** How many finished sessions of a group two people were both at. */
function sharedSessions(ctx: Context, groupId: GroupId, a: PlayerId, b: PlayerId): number {
  let count = 0
  for (const session of ctx.db.rows('sessions')) {
    if (session.groupId !== groupId || session.status !== 'finished') continue
    const there = whoWasThere(ctx, session.id)
    if (there.has(a) && there.has(b)) count++
  }
  return count
}

/** What a review's link says, read from the group's rows the way the screens read them. */
function reviewAboutFacts(ctx: Context, groupId: GroupId, about: ReviewAbout): AboutFacts | null {
  const sessions = ctx.db.rows('sessions').filter((row) => row.groupId === groupId)
  const present = new Map<SessionId, Set<PlayerId>>()
  if (about.kind === 'session') present.set(about.sessionId, whoWasThere(ctx, about.sessionId))
  const matches = ctx.db.rows('matches')
  const named =
    about.kind === 'match'
      ? matches.filter((match) => match.id === about.matchId)
      : about.kind === 'session'
        ? []
        : matches.filter(
            (match) =>
              match.context.kind === 'competition' &&
              match.context.competitionId === about.competitionId,
          )
  const ids = new Set(named.map((match) => match.id))
  const eventsByMatch = new Map<MatchId, MatchEvent[]>()
  for (const event of ctx.db.rows('matchEvents')) {
    if (!ids.has(event.matchId)) continue
    const list = eventsByMatch.get(event.matchId) ?? []
    list.push(event)
    eventsByMatch.set(event.matchId, list)
  }
  return aboutFacts(about, groupId, {
    present,
    sessions,
    matches: named,
    eventsByMatch,
    competitions: ctx.db.rows('competitions'),
  })
}

function refuseAwardBallot(refusal: AwardBallotRefusal): never {
  switch (refusal) {
    case 'notOpen':
      return refuse('conflict', 'The championship has not finished')
    case 'closed':
      return refuse('conflict', 'This poll is closed')
    case 'notVoter':
      return refuse('forbidden', 'Only who played the championship ranks it')
    case 'self':
      return refuse('invalid', 'You cannot rank yourself')
    case 'notCandidate':
      return refuse('invalid', 'Rank only who played; for the goalkeeper award, who plays in goal')
  }
}

function refuseReview(refusal: ReviewRefusal): never {
  switch (refusal) {
    case 'self':
      return refuse('forbidden', 'You cannot review yourself')
    case 'outsider':
      return refuse('forbidden', 'Only people in the group review its players')
    case 'notInGroup':
      return refuse('notFound', 'Player is not in this group')
    case 'minor':
      return refuse('forbidden', 'Only organizers review a minor')
    case 'neverPlayedTogether':
      return refuse('forbidden', 'Review only someone you have played with')
    case 'notThere':
      return refuse('forbidden', 'Both must have taken part in what the review is about')
    case 'notFinished':
      return refuse('conflict', 'What the review is about has not finished')
    case 'otherGroup':
      return refuse('invalid', 'What the review is about is not of this group')
  }
}

/** The facts an entry policy can ask about one person in one group. */
function trustProfile(ctx: Context, groupId: GroupId, playerId: PlayerId) {
  return factsOf(ctx).trustProfile(groupId, found(ctx.db.get('players', playerId), 'Player'))
}

/**
 * Who came and had a place: the waiting list pays nothing, as the screens that
 * ask for the money count only the confirmed.
 */
function presentAt(ctx: Context, session: Session): Attendance[] {
  const rows = ctx.db.rows('attendances').filter((row) => row.sessionId === session.id)
  return rosterOf(session.capacity, rows).confirmed.filter((row) => row.present !== false)
}

/**
 * An id the caller made for a new row: one in use would write over that row,
 * of this group or another (C23.12). A resent command never gets here, as its
 * command id is acknowledged before any handler runs.
 */
function refuseTakenId(ctx: Context, resource: ResourceName, id: string): void {
  if (ctx.db.get(resource, id) !== undefined) refuse('conflict', 'This id is taken')
}

/**
 * The session's court price as an expense paid by the pot, an equal part for
 * each one present in the order they answered: members billed monthly and a
 * hired goalkeeper leave theirs to the pot (`courtSplit`). With nobody left to
 * charge the pot carries all of it. Says why when it records nothing: no
 * price, already recorded, or nobody there.
 */
function recordCourt(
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

function groupLedger(ctx: Context, groupId: GroupId) {
  return ctx.db.rows('ledger').filter((entry) => entry.groupId === groupId)
}

/** The signed-in actor and what the group lets them do in the caixa. */
function ledgerActor(ctx: Context, groupId: GroupId): { actor: PlayerId; access: LedgerAccess } {
  const group = found(ctx.db.get('groups', groupId), 'Group')
  const access = ledgerAccess(standingOf(ctx, groupId, signedIn(ctx)), group.ledger)
  if (access.sees === 'none') refuse('forbidden', 'Not a member of this group')
  return { actor: actingIn(ctx, groupId), access }
}

/**
 * Money moves only between the pot and people of the group: members, or
 * anyone who came to one of its sessions.
 */
function knownParties(ctx: Context, groupId: GroupId, parties: readonly Party[]): void {
  const known = new Set<PlayerId>()
  for (const row of membershipsOf(ctx.db)) {
    if (row.groupId === groupId) known.add(row.playerId)
  }
  for (const playerId of factsOf(ctx).attendees(groupId)) known.add(playerId)
  if (parties.some((party) => party !== 'pot' && !known.has(party))) {
    refuse('invalid', 'Not a player of this group')
  }
}

function groupSession(ctx: Context, groupId: GroupId, sessionId: SessionId): void {
  const session = found(ctx.db.get('sessions', sessionId), 'Session')
  if (session.groupId !== groupId) refuse('invalid', 'A session of another group')
}

function ledgerCompetition(ctx: Context, groupId: GroupId, competitionId: CompetitionId): void {
  const competition = found(ctx.db.get('competitions', competitionId), 'Competition')
  if (competition.groupId !== groupId) refuse('invalid', 'A championship of another group')
}

/** A rateio of this group, and only its members (or the pot) in what happens inside it. */
function inPool(ctx: Context, groupId: GroupId, poolId: PoolId, parties: readonly Party[]): void {
  const pool = found(ctx.db.get('pools', poolId), 'Rateio')
  if (pool.groupId !== groupId) refuse('invalid', 'A rateio of another group')
  if (poolProblem(pool, parties) !== undefined) refuse('invalid', 'Not a member of this rateio')
}

/** What a payment names, checked the same whoever records it and whenever. */
type PaymentFacts = {
  from: Party
  to: Party
  amount: number
  settles?: LedgerEntryId | undefined
  poolId?: PoolId | undefined
  sessionId?: SessionId | undefined
  competitionId?: CompetitionId | undefined
}

/**
 * The checks every payment passes, recorded by hand (`registerPayment`), said
 * by its payer (`claimPayment`) or confirmed later (`confirmPaymentClaim`,
 * which runs them again: a fee may have been paid or reversed meanwhile).
 * Parties of the group; a fee is settled by its own player, to the pot, in
 * full, once; a rateio, pelada or championship of the group.
 */
function checkPayment(ctx: Context, groupId: GroupId, payment: PaymentFacts): void {
  knownParties(ctx, groupId, [payment.from, payment.to])
  if (payment.settles !== undefined) {
    const charge = found(ctx.db.get('ledger', payment.settles), 'Charge')
    const matches =
      charge.kind === 'charge' &&
      charge.groupId === groupId &&
      charge.playerId === payment.from &&
      payment.to === 'pot' &&
      charge.amount === payment.amount
    if (!matches) refuse('invalid', 'A payment settles its own charge, to the pot, in full')
    if (paidCharges(groupLedger(ctx, groupId)).has(charge.id)) {
      refuse('conflict', 'This charge is already marked as paid')
    }
    if (supersededIds(groupLedger(ctx, groupId)).has(charge.id)) {
      refuse('conflict', 'This charge was reversed')
    }
  }
  if (payment.poolId !== undefined) {
    inPool(ctx, groupId, payment.poolId, [payment.from, payment.to])
  }
  if (payment.sessionId !== undefined) groupSession(ctx, groupId, payment.sessionId)
  if (payment.competitionId !== undefined) {
    ledgerCompetition(ctx, groupId, payment.competitionId)
  }
}

function groupClaims(ctx: Context, groupId: GroupId): PaymentClaim[] {
  return ctx.db.rows('paymentClaims').filter((claim) => claim.groupId === groupId)
}

/** Attachments must have been uploaded to this group. */
function groupAttachments(
  ctx: Context,
  groupId: GroupId,
  ids: readonly AttachmentId[] | undefined,
): AttachmentId[] {
  for (const id of ids ?? []) {
    const attachment = found(ctx.db.get('attachments', id), 'Attachment')
    if (attachment.groupId !== groupId) refuse('invalid', 'An attachment of another group')
  }
  return [...(ids ?? [])]
}

/** The player themself, or an organizer of a group they are in. */
function mayEditPlayer(ctx: Context, player: Player): boolean {
  const actor = signedIn(ctx)
  return (
    isActor(ctx.db, actor, player.id) ||
    membershipsOf(ctx.db).some(
      (row) =>
        row.playerId === player.id && can(standingOf(ctx, row.groupId, actor), 'roster.edit'),
    )
  )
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
  if (playerGroups.has(input.groupId) && !offering) refuse('conflict', 'Already in this group')
  return player
}

/** A photo must have been uploaded for this very player. */
function playerPhoto(ctx: Context, playerId: PlayerId, photoId: PhotoId): PhotoId {
  const photo = found(ctx.db.get('photos', photoId), 'Photo')
  if (photo.playerId !== playerId) refuse('invalid', 'A photo of someone else')
  return photo.id
}

/**
 * A line of play (a goal, a card, a moment, extra time, a shoot-out) goes on a
 * match that started: on one ahead it would wait unseen and greet its kick-off
 * as a score. A result entered afterwards starts the game first.
 */
function startedOnly(match: Match): void {
  if (match.status === 'scheduled') {
    refuse('conflict', 'This match has not started: start it, or record its result')
  }
}

function eventBase(
  ctx: Context,
  input: { eventId: MatchEventId; matchId: MatchId; at: Instant; seq: number },
) {
  const match = found(ctx.db.get('matches', input.matchId), 'Match')
  const recordedBy = allowMatch(ctx, match)
  if (match.status === 'discarded') refuse('conflict', 'This match was discarded')
  if (ctx.db.get('matchEvents', input.eventId)) refuse('conflict', 'This event id is taken')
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
function playedIn(ctx: Context, match: Match) {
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

function inMatch(match: Pick<Match, 'homeTeamId' | 'awayTeamId'>, teamId: TeamId): void {
  if (teamId !== match.homeTeamId && teamId !== match.awayTeamId) {
    refuse('invalid', 'Not a team of this match')
  }
}

function matchLog(ctx: Context, matchId: MatchId): MatchEvent[] {
  return ctx.db.rows('matchEvents').filter((event) => event.matchId === matchId)
}

/** A shoot-out as the commands that write one take it, without its line's stamp. */
type ShootoutInput = Omit<CommandData<'recordShootout'>, 'eventId' | 'matchId' | 'at' | 'seq'>

/**
 * Everything a shoot-out must be before the first write: its teams are the
 * match's, its kick ids are new and unique (`ids` holds those already used by
 * the same command), and kicks written whole decide it.
 */
function checkShootout(
  ctx: Context,
  match: Pick<Match, 'homeTeamId' | 'awayTeamId'>,
  input: ShootoutInput,
  ids: Set<MatchEventId>,
): void {
  if (input.first !== undefined) inMatch(match, input.first)
  for (const kick of input.kicks ?? []) {
    inMatch(match, kick.teamId)
    if (ids.has(kick.eventId) || ctx.db.get('matchEvents', kick.eventId)) {
      refuse('conflict', 'This event id is taken')
    }
    ids.add(kick.eventId)
  }
  if (input.kicks === undefined) return
  function sideOf(teamId: TeamId): 'home' | 'away' {
    return teamId === match.homeTeamId ? 'home' : 'away'
  }
  const state = shootoutState(
    input.kicks.map((kick) => ({ side: sideOf(kick.teamId), scored: kick.outcome === 'scored' })),
    input.bestOf,
    input.first === undefined ? undefined : sideOf(input.first),
  )
  if (state.winner === undefined) refuse('invalid', 'These kicks do not decide it')
}

/** Put a shoot-out's line, then each of its kicks one `seq` later, in order. */
function putShootout(
  ctx: Context,
  base: Omit<Extract<MatchEvent, { type: 'shootout' }>, 'type' | 'bestOf'>,
  input: ShootoutInput,
): void {
  const style: ShootoutStyle | undefined = input.style
  ctx.db.put('matchEvents', {
    ...base,
    type: 'shootout',
    bestOf: input.bestOf,
    ...(style === undefined ? {} : { style }),
    ...(input.first === undefined ? {} : { first: input.first }),
    ...(input.score === undefined ? {} : { score: input.score }),
  })
  input.kicks?.forEach((kick, index) => {
    ctx.db.put('matchEvents', {
      id: kick.eventId,
      matchId: base.matchId,
      at: base.at,
      seq: base.seq + index + 1,
      recordedBy: base.recordedBy,
      source: base.source,
      status: base.status,
      type: 'kick',
      shootoutId: base.id,
      teamId: kick.teamId,
      order: index + 1,
      outcome: kick.outcome,
      ...(kick.takerId === undefined ? {} : { takerId: kick.takerId }),
      ...(kick.keeperId === undefined ? {} : { keeperId: kick.keeperId }),
    })
  })
}

/** Refuse anyone who is neither in the group nor in the session. */
function mayPlay(ctx: Context, session: Session, playerIds: readonly PlayerId[]): void {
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
  if (playerIds.some((id) => !known.has(id))) refuse('invalid', 'Not a player of this session')
}

/** A day's (or a championship's) drafts that were not taken away. */
function draftsOf(ctx: Context, context: TeamDraftContext): TeamDraft[] {
  return ctx.db
    .rows('teamDrafts')
    .filter(
      (draft) =>
        sameDraftContext(draft.context, context) && !ctx.db.deletion('teamDraft', draft.id),
    )
}

/**
 * Whose drafts these are, checked for the actor: who may operate a day's
 * board, or who manages a championship. Answers with the actor and the group.
 */
function draftsAllowed(
  ctx: Context,
  context: TeamDraftContext,
): { actor: PlayerId; groupId: GroupId } {
  if (context.kind === 'session') {
    const session = found(ctx.db.get('sessions', context.sessionId), 'Session')
    const actor = allow(ctx, session.groupId, 'board.operate')
    return { actor, groupId: session.groupId }
  }
  const competition = found(ctx.db.get('competitions', context.competitionId), 'Competition')
  if (competition.groupId === undefined) refuse('forbidden', 'This competition has no organizer')
  const actor = allow(ctx, competition.groupId, 'competition.manage')
  return { actor, groupId: competition.groupId }
}

/** Whether new drafts may be made, or changed, there now. */
function draftable(ctx: Context, context: TeamDraftContext): void {
  if (context.kind === 'session') {
    const session = found(ctx.db.get('sessions', context.sessionId), 'Session')
    if (session.status === 'cancelled') refuse('conflict', 'A cancelled session has no teams')
    return
  }
  const competition = found(ctx.db.get('competitions', context.competitionId), 'Competition')
  if (competition.status === 'finished') refuse('conflict', 'This competition is over')
}

/** A draft someone who may edit its teams is about to change. */
function standingDraft(ctx: Context, draftId: string): { draft: TeamDraft; groupId: GroupId } {
  const draft = found(ctx.db.get('teamDrafts', draftId), 'Draft')
  if (ctx.db.deletion('teamDraft', draft.id)) refuse('notFound', 'Draft not found')
  const { groupId } = draftsAllowed(ctx, draft.context)
  draftable(ctx, draft.context)
  return { draft, groupId }
}

/**
 * Who a draft may name: whoever may play the day (a championship: whoever is
 * in its group or on its rosters and list), and whoever one of the same drafts
 * already names (a copy of a draft keeps who has left since).
 */
function mayBeDrafted(
  ctx: Context,
  context: TeamDraftContext,
  groupId: GroupId,
  playerIds: readonly PlayerId[],
): void {
  const drafted = new Set(
    draftsOf(ctx, context).flatMap((draft) => draft.teams.flatMap((team) => squadOf(team.lineup))),
  )
  const named = playerIds.filter((id) => !drafted.has(id))
  if (context.kind === 'session') {
    mayPlay(ctx, found(ctx.db.get('sessions', context.sessionId), 'Session'), named)
    return
  }
  /* A roster keeps whoever left the group since, and so may a copy of it. */
  const competition = found(ctx.db.get('competitions', context.competitionId), 'Competition')
  const known = new Set([
    ...competitionPlayers(competition),
    ...membershipsOf(ctx.db)
      .filter((row) => row.groupId === groupId)
      .map((row) => row.playerId),
  ])
  if (named.some((id) => !known.has(id))) refuse('invalid', 'Not a player of this group')
}

/** Store a new draft, or a copy of one, wherever it belongs. */
function newDraft(
  ctx: Context,
  context: TeamDraftContext,
  input: {
    draftId: TeamDraftId
    number: number
    name?: TeamDraftName | undefined
    teams: BoardTeam[]
    at: Instant
  },
): void {
  const { actor, groupId } = draftsAllowed(ctx, context)
  draftable(ctx, context)
  if (ctx.db.get('teamDrafts', input.draftId)) refuse('conflict', 'This draft id is taken')
  if (draftsOf(ctx, context).length >= maxTeamDrafts) refuse('conflict', 'Too many drafts')
  const ids = new Set(input.teams.map((team) => team.id))
  if (ids.size !== input.teams.length) refuse('invalid', 'A team is in a draft once')
  mayBeDrafted(
    ctx,
    context,
    groupId,
    input.teams.flatMap((team) => squadOf(team.lineup)),
  )
  const added = input.teams.map((team) => ({ teamId: team.id, before: null, after: team }))
  for (const change of added) teamAvatar(ctx, groupId, change)
  ctx.db.put('teamDrafts', {
    id: input.draftId,
    context,
    number: input.number,
    ...(input.name === undefined ? {} : { name: input.name }),
    teams: draftTeamsAfter([], added) ?? [],
    createdBy: actor,
    createdAt: input.at,
  })
}

/** Validate and build a session match. The sides are copied into it. */
function newSessionMatch(
  ctx: Context,
  session: Session,
  input: CommandData<'startSessionMatch'>,
): Omit<Match, 'status'> {
  if (ctx.db.get('matches', input.matchId)) refuse('conflict', 'This match id is taken')
  if (session.status === 'cancelled') refuse('conflict', 'A cancelled session has no matches')
  const { home, away } = input
  if (home.id === away.id) refuse('invalid', 'A team cannot play itself')
  if (sharedPlayers(home.lineup, away.lineup).length > 0) {
    refuse('invalid', 'A player cannot be on both sides')
  }
  for (const team of [home, away]) {
    const row = ctx.db.get('teams', team.id)
    if (row && row.sessionId !== session.id) refuse('conflict', 'A team of another session')
    mayPlay(ctx, session, squadOf(team.lineup))
  }
  /*
   * With `keepAsTeams` the board follows the lineups, so nobody is borrowed:
   * a side may only mark as reforcos who its board team marks. A one-match
   * loan would otherwise be written back as a reforco for the whole day.
   */
  if (input.keepAsTeams) {
    for (const team of [home, away]) {
      const row = ctx.db.get('teams', team.id)
      const carried = new Set(row ? reinforcementsOf(row) : [])
      if (reinforcementsOf(team).some((id) => !carried.has(id))) {
        refuse('invalid', 'Teams that follow the match lend nobody')
      }
    }
  }
  if (input.place !== undefined) checkInPlaces(ctx, sessionPlaces(session), input.place)
  return sessionMatchOf(input, {
    session,
    teams: ctx.db.rows('teams').filter((row) => row.sessionId === session.id),
  })
}

/** The rows of a day that a start reads (`sessionMatchStarted`). */
function dayToStart(ctx: Context, session: Session): DayToStart {
  return {
    session,
    group: ctx.db.get('groups', session.groupId),
    teams: ctx.db.rows('teams').filter((team) => team.sessionId === session.id),
    matches: ctx.db
      .rows('matches')
      .filter((row) => row.context.kind === 'session' && row.context.sessionId === session.id),
  }
}

/** After a mix the session's teams follow the lineups; whoever joined leaves their old team. */
function teamsFollow(ctx: Context, session: Session, home: TeamSheet, away: TeamSheet): void {
  const board = ctx.db.rows('teams').filter((team) => team.sessionId === session.id)
  for (const team of teamsAfterMix(board, home, away, session.id)) ctx.db.put('teams', team)
}

/** One match at a time per session. */
function refuseSecondLive(ctx: Context, match: Match): void {
  const { context } = match
  if (context.kind !== 'session') return
  const running = ctx.db
    .rows('matches')
    .some(
      (row) =>
        row.id !== match.id &&
        row.status === 'live' &&
        row.context.kind === 'session' &&
        row.context.sessionId === context.sessionId,
    )
  if (running) refuse('conflict', 'A match is already being played')
}

function checkPlace(ctx: Context, venueId: VenueId, courtId: CourtId | undefined): void {
  const venue = found(ctx.db.get('venues', venueId), 'Venue')
  if (courtId !== undefined && !venue.courts.some((court) => court.id === courtId)) {
    refuse('invalid', 'Not a court of this venue')
  }
}

/** Every venue and court listed exists, and each court is of its venue. */
function checkUses(ctx: Context, uses: readonly VenueUse[]): void {
  for (const use of uses) {
    const venue = found(ctx.db.get('venues', use.venueId), 'Venue')
    if (use.courtIds.some((id) => !venue.courts.some((court) => court.id === id))) {
      refuse('invalid', 'Not a court of this venue')
    }
  }
}

/** A match's place is one of the places in use: a listed venue, and a court in use there. */
function checkInPlaces(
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

/** The groups someone organizes, and the clubs they manage. */
function reachOf(ctx: Context, actor: Actor) {
  return probesOf(ctx).venueReach(actor)
}

/**
 * The venue, if the actor may edit it: a manager of its club once claimed;
 * until then, someone who runs a group that usually plays there (the same
 * rule as the UI's, from the domain).
 */
function editableVenue(ctx: Context, venueId: VenueId): { actor: PlayerId; venue: Venue } {
  const actor = personActing(ctx)
  const venue = found(ctx.db.get('venues', venueId), 'Venue')
  const reach = reachOf(ctx, actor)
  if (!mayEditVenue(venue, actor, reach.adminOf, reach.managerOf)) {
    refuse('forbidden', 'Not allowed: venue.edit')
  }
  return { actor, venue }
}

/** A booking of the series from this one on, this one included, that still holds its court. */
function followingOf(ctx: Context, booking: Booking): Booking[] {
  if (booking.seriesId === undefined) return [booking]
  return ctx.db
    .rows('bookings')
    .filter(
      (row) =>
        row.seriesId === booking.seriesId && row.startsAt >= booking.startsAt && holdsCourt(row),
    )
}

/** A venue media item of a venue the actor may edit. */
function editableVenueMedia(ctx: Context, mediaId: VenueMediaId): VenueMedia {
  const media = found(ctx.db.get('venueMedia', mediaId), 'Media')
  editableVenue(ctx, media.venueId)
  return media
}

/** A file uploaded for this venue, of the kind asked, and shown nowhere yet. */
function venueFileOf(
  ctx: Context,
  venueId: VenueId,
  fileId: MediaFileId,
  kind: 'image' | 'video',
): void {
  const file = found(ctx.db.get('mediaFiles', fileId), 'Media file')
  if (!sameFileOwner(file.owner, { kind: 'venue', venueId })) {
    refuse('invalid', 'A file of somewhere else')
  }
  if (isVideoType(file.contentType) !== (kind === 'video')) refuse('invalid', `Not a ${kind}`)
  const taken = ctx.db.rows('venueMedia').some((row) => filesOf(row.source).includes(fileId))
  if (taken) refuse('conflict', 'This file is already shown')
}

/** Venues are shared, so every edit says who made it. Append-only. */
function logVenueChange(
  ctx: Context,
  change: {
    changeId: VenueChangeId
    venueId: VenueId
    by: PlayerId
    kind: VenueChangeKind
    courtId?: CourtId
  },
): void {
  ctx.db.put('venueChanges', {
    id: change.changeId,
    venueId: change.venueId,
    by: change.by,
    at: ctx.now,
    kind: change.kind,
    ...(change.courtId === undefined ? {} : { courtId: change.courtId }),
  })
}

/** Append the event that settles a claim, if the actor may settle it. */
function settleClaim(
  ctx: Context,
  input: {
    eventId: MatchEventId
    matchId: MatchId
    at: Instant
    seq: number
    targetId: MatchEventId
  },
  type: 'confirm' | 'reject',
): void {
  const match = found(ctx.db.get('matches', input.matchId), 'Match')
  const actor = actingInMatch(ctx, match)
  const claim = found(ctx.db.get('matchEvents', input.targetId), 'Claim')
  if (claim.type !== 'claim' || claim.matchId !== match.id)
    refuse('conflict', 'Not a claim of this match')
  const events = ctx.db.rows('matchEvents').filter((event) => event.matchId === match.id)
  const state = claimsOf(events).find((row) => row.event.id === claim.id)?.state
  if (state !== 'pending') refuse('conflict', 'This claim was already settled')

  const groupId = groupOfMatch(ctx, match)
  const operatesBoard =
    groupId !== undefined && can(standingOf(ctx, groupId, signedIn(ctx)), 'board.operate')
  const { played, atSession } = playedIn(ctx, match)
  const witnesses = claimWitnesses(played, atSession)
  const allowed = claimPermissions({
    claim,
    onPitch: witnesses,
    playerId: actor,
    operatesBoard,
  })
  if (!allowed[type]) refuse('forbidden', `Not allowed to ${type} this claim`)
  refuseTakenId(ctx, 'matchEvents', input.eventId)
  ctx.db.put('matchEvents', {
    id: input.eventId,
    matchId: match.id,
    at: input.at,
    seq: input.seq,
    recordedBy: actor,
    source: operatesBoard ? 'admin' : 'claim',
    status: 'official',
    type,
    targetId: claim.id,
  })
}

/** Everything a championship's projections read. */
function championshipData(ctx: Context, competition: Competition) {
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
function joinState(ctx: Context, competition: Competition) {
  const { view } = championshipData(ctx, competition)
  return { firstStageComplete: view.stages[0]?.complete ?? false, now: ctx.now }
}

/**
 * Bring a championship up to date: create the games its format now wants,
 * re-pair unplayed knockout games an earlier result changed, set aside what
 * no longer fits, and keep its status in step with having a champion. Played
 * games are never touched. Returns whether anything changed.
 */
function settleCompetition(ctx: Context, competitionId: CompetitionId): boolean {
  const competition = ctx.db.get('competitions', competitionId)
  if (!competition) return false
  const own = competitionMatches(ctx, competition.id)
  const ids = new Set(own.map((match) => match.id))
  const events = new Map<MatchId, MatchEvent[]>()
  for (const event of ctx.db.rows('matchEvents')) {
    if (!ids.has(event.matchId)) continue
    events.set(event.matchId, [...(events.get(event.matchId) ?? []), event])
  }
  const rulings = ctx.db.rows('rulings').filter((row) => row.competitionId === competition.id)
  const view = championshipOf(competition, own, events, rulings)
  const next = reconcile(competition, own, events, view)
  const changed = [...next.create, ...next.repair, ...next.shelve, ...next.unshelve]
  for (const match of changed) ctx.db.put('matches', match)
  /* Settled again: a new game can decide nothing, but a shelved one can free a fixture. */
  const after =
    changed.length === 0
      ? view
      : championshipOf(competition, competitionMatches(ctx, competition.id), events, rulings)
  const status = after.champion === undefined ? 'running' : 'finished'
  if (status !== competition.status) {
    /* The awards' vote counts from the moment it ended; running again, it has neither end nor close. */
    const next: typeof competition = { ...competition, status }
    delete next.voteClosedAt
    if (status === 'finished') next.finishedAt = ctx.now
    else delete next.finishedAt
    ctx.db.put('competitions', next)
  }
  return changed.length > 0 || status !== competition.status
}

/** The competition a command's input points at, through a game or directly. */
function competitionsTouched(ctx: Context, input: unknown): CompetitionId[] {
  if (typeof input !== 'object' || input === null) return []
  const ids: CompetitionId[] = []
  if ('competitionId' in input && typeof input.competitionId === 'string') {
    const competition = ctx.db.get('competitions', CompetitionIdSchema.parse(input.competitionId))
    if (competition) ids.push(competition.id)
  }
  if ('matchId' in input && typeof input.matchId === 'string') {
    const match = ctx.db.get('matches', MatchId.parse(input.matchId))
    if (match?.context.kind === 'competition') ids.push(match.context.competitionId)
  }
  /* Accepting a team into a championship can create its games. */
  if ('callId' in input && typeof input.callId === 'string') {
    const call = ctx.db.get('openCalls', OpenCallId.parse(input.callId))
    if (call !== undefined && call.kind !== 'session') ids.push(call.competitionId)
  }
  return ids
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

/**
 * Bookings are not real yet (no venue answers outside the app, nothing is
 * paid), so where the area is closed nothing new holds a court (C24.11).
 * Cancelling and declining stay open: a stored booking never traps a venue.
 */
function bookingsOpen(ctx: Context): void {
  if (!ctx.open.bookings) refuse('unavailable', 'Court bookings are not open yet')
}

/* --------------------------------- Discovery -------------------------------- */

/** A championship the group runs, which its calls may point at. */
function groupCompetition(ctx: Context, competitionId: CompetitionId, groupId: GroupId) {
  const competition = found(ctx.db.get('competitions', competitionId), 'Competition')
  if (competition.groupId !== groupId) refuse('invalid', 'Not a championship of this group')
  if (competition.status === 'finished') refuse('conflict', 'This competition is over')
  return competition
}

/**
 * Whether someone answering a call meets its policy. Members are held to the
 * group's own rules for their standing; an outsider to what the network may
 * know about them, and a minor is never matched across groups at all. The mock
 * builds the network card from every group's raw rows; the real API serves the
 * card and never the rows behind it (architecture.md 10).
 */
function callDecision(ctx: Context, call: OpenCall, playerId: PlayerId) {
  const standing = standingOf(ctx, call.groupId, playerId)
  const rule = ruleForStanding(call.policy, standing)
  if (standing !== 'outsider') {
    return evaluateEntry(rule, trustProfile(ctx, call.groupId, playerId))
  }
  /* An outsider is known by their Person, who may have no Player anywhere (every sign-up from P3b). */
  const fact = factsOf(ctx).networkCard(playerId, ctx.now)
  if (fact.kind === 'unknown') refuse('notFound', 'Player not found')
  if (fact.kind === 'minor') refuse('forbidden', 'Minors are never matched across groups')
  const { card } = fact
  /* An outsider has no vouch and no debt in a group they are not in. */
  return evaluateEntry(rule, outsiderProfile(card, { vouched: false, hasDebt: false }))
}

/**
 * Ids the caller made for a new person or a new place in a group: one in use
 * would overwrite someone (a profile with an account, another group's
 * member), and so would a removed membership's, which `restoreMember` puts
 * back as it was over whatever took its id.
 */
function refuseTakenIds(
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
  if (player || membership) refuse('conflict', 'This id is taken')
}

/*
 * Person and Player, P2 (docs/design/person-player.md): the helpers of the
 * commands that make, edit, link and join Players.
 */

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
 * Whether a Player is someone's: linked to a Person, or holding one aside
 * while their erasure waits (`requestErasure`). Such a Player reads as a
 * guest's, but it is not offered, claimed, joined or renamed as one: a cancel
 * gives it back to its person as it was.
 */
function taken(player: Player): boolean {
  return identityIsPersons(player)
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
      refuse('conflict', 'An upload named is in use')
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
  if (demotesLastAdmin) refuse('conflict', 'A group needs at least one organizer')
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
 * who left over a visitor) and its own view.
 */
function joinPlayers(
  ctx: Context,
  groupId: GroupId,
  keep: Player,
  merge: Player,
  who: { by: PlayerId } | { personId: PersonId },
): Player {
  if (meetOnADay(ctx.db, groupId, keep.id, merge.id)) {
    refuse('conflict', 'Both were there on one day: correct that day first')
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
      : kept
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

/** One line of a group's log of links, by the command that made the change (`player-link.ts`). */
type LinkLine = PlayerLink extends infer Line
  ? Line extends PlayerLink
    ? Omit<Line, 'id' | 'at'>
    : never
  : never

function logLink(ctx: Context, line: LinkLine): void {
  ctx.db.put(
    'playerLinks',
    PlayerLink.parse({ ...line, id: PlayerLinkId.parse(ctx.newId()), at: ctx.now }),
  )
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
  if (taken(player)) refuse('conflict', 'Someone is linked to this player')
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
  if (codeTaken(ctx, person, code)) refuse('conflict', 'This code is taken')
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

/**
 * Whether a command mints a person's code (`Context.mintsCodes`): always when
 * it arrives; sent again from the log (a restore's replay), only when the log
 * recorded ids for it. A replay reproduces what the log recorded: a
 * `setPersonCode` logged before the API minted codes (C27.16) took no id and
 * set the code it carries, and keeps that code; one logged since took its ids
 * and mints the same code from them (`playerCodeOfId`).
 */
export function mintsCodesFor(logged?: readonly string[]): boolean {
  return logged === undefined || logged.length > 0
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
  return refuse('conflict', 'No free code was found: ask again')
}

/**
 * The actor's Player in a group, made when they have none (a Person coming
 * in by a call, a championship, an invitation or a link): a visitor, or a
 * member when `membership` is given, in which case a Player of theirs that
 * left or visited becomes a member again (design section 3.4: the same
 * Player). An actor with no Person is refused: every account is one from
 * P3b (`auth_user.person_id`).
 */
function playerForPerson(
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

/**
 * Someone who joins a championship plays for the group: as its guest, unless
 * already in it. Answers who the group's rows name: their Player there.
 */
function ensureGuest(
  ctx: Context,
  groupId: GroupId,
  personId: PlayerId,
  membershipId: MembershipId,
  invitedBy: PlayerId,
): PlayerId {
  return playerForPerson(ctx, groupId, personId, {
    id: playerIdFor(membershipId, undefined),
    membership: {
      id: membershipId,
      groupId,
      playerId: personId,
      role: 'guest',
      billing: storedBilling('unset'),
      attributes: {},
      invitedBy,
      joinedAt: ctx.now,
    },
  })
}

/** Who `ensureGuest` will name, worked out before anything is written. */
function guestIdFor(
  ctx: Context,
  groupId: GroupId,
  personId: PlayerId,
  membershipId: MembershipId,
): PlayerId {
  if (ctx.db.get('people', personId) === undefined) return personId
  return ownPlayerIn(ctx.db, groupId, personId)?.id ?? playerIdFor(membershipId, undefined)
}

/** Teams after a change, refused as `changeCompetitionTeams` would refuse it. */
function checkedTeams(
  ctx: Context,
  competition: Competition,
  teams: CompetitionTeam[],
): CompetitionTeam[] {
  const problem = competitionTeamsProblem(teams, {
    competition,
    before: competition.teams,
    rulings: ctx.db.rows('rulings').filter((row) => row.competitionId === competition.id),
    now: ctx.now,
  })
  if (problem === 'closed') refuse('conflict', 'Registration is closed')
  if (problem !== undefined) refuse('invalid', problem)
  return teams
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

/** Bring an accepted player in: confirmed for the session, or on the team's bench. */
function admitPlayer(
  ctx: Context,
  call: PlayerCall,
  personId: PlayerId,
  ids: { attendanceId: AttendanceId; membershipId: MembershipId },
  by: PlayerId,
): void {
  switch (call.kind) {
    case 'session': {
      /* A hired keeper is the group's visitor (design section 3.7): their Player there names the day. */
      const session = found(ctx.db.get('sessions', call.sessionId), 'Session')
      const visitor = guestIdFor(ctx, session.groupId, personId, ids.membershipId)
      const existing = ctx.db
        .rows('attendances')
        .find((row) => row.sessionId === call.sessionId && row.playerId === visitor)
      if (existing === undefined) refuseTakenId(ctx, 'attendances', ids.attendanceId)
      playerForPerson(ctx, session.groupId, personId, { id: visitor })
      /* A promised place: outside the waiting line, so a full day does not send them to wait. */
      ctx.db.put('attendances', {
        id: existing?.id ?? ids.attendanceId,
        sessionId: call.sessionId,
        playerId: visitor,
        answer: 'in',
        answeredAt: existing?.answer === 'in' ? existing.answeredAt : ctx.now,
        present: existing?.present ?? null,
        booked: call.id,
      })
      return
    }
    case 'competitionTeam': {
      const competition = groupCompetition(ctx, call.competitionId, call.groupId)
      const team = competition.teams.find((row) => row.id === call.teamId)
      if (!team) refuse('conflict', 'This team left the championship')
      const playerId = guestIdFor(ctx, call.groupId, personId, ids.membershipId)
      if (teamRoster(team).includes(playerId)) return
      const teams = competition.teams.map((row) =>
        row.id === team.id
          ? { ...row, lineup: { ...row.lineup, bench: [...row.lineup.bench, playerId] } }
          : row,
      )
      const checked = checkedTeams(ctx, competition, teams)
      ensureGuest(ctx, call.groupId, personId, ids.membershipId, by)
      ctx.db.put('competitions', { ...competition, teams: checked })
      return
    }
  }
}

/**
 * A team's new picture must be an image the team's group keeps. One it already
 * had is not checked again, so putting it back is never refused.
 */
function teamAvatar(ctx: Context, groupId: GroupId | undefined, change: TeamChange): void {
  const avatar = change.after?.avatar
  if (avatar === undefined || avatar === change.before?.avatar) return
  if (groupId === undefined) refuse('invalid', 'A team without a group has no picture')
  groupPicture(ctx, groupId, avatar)
}

/** A picture set on a group or one of its teams must be an image that group keeps. */
function groupPicture(ctx: Context, groupId: GroupId, avatar: MediaFileId): void {
  const file = found(ctx.db.get('mediaFiles', avatar), 'Picture')
  if (file.owner.kind !== 'group' || file.owner.groupId !== groupId) {
    refuse('invalid', 'A picture of another group')
  }
  if (!MediaImageType.safeParse(file.contentType).success) refuse('invalid', 'Not a picture')
}

/** Enter an accepted team with its captain on the bench, in the first free palette colour. */
function admitTeam(
  ctx: Context,
  call: Extract<OpenCall, { kind: 'competitionEntry' }>,
  application: TeamApplication,
  ids: { teamId: TeamId; membershipId: MembershipId },
  by: PlayerId,
): void {
  const competition = groupCompetition(ctx, call.competitionId, call.groupId)
  if (!mayAddTeams(competition, joinState(ctx, competition))) {
    refuse('conflict', 'No team can join this competition now')
  }
  const lineup = emptyLineup(competition.playersPerTeam)
  /* The captain plays for the group: their Player there goes on the bench. */
  const captain = guestIdFor(ctx, call.groupId, application.playerId, ids.membershipId)
  const team: CompetitionTeam = {
    id: ids.teamId,
    name: application.teamName,
    colours: paletteColours(freePaletteEntry(competition.teams)),
    lineup: { ...lineup, bench: [captain] },
    order: Math.min(competition.teams.length, 99),
    cardOrder: [],
  }
  const teams = checkedTeams(ctx, competition, [...competition.teams, team])
  ensureGuest(ctx, call.groupId, application.playerId, ids.membershipId, by)
  ctx.db.put('competitions', { ...competition, teams })
}

/** The call with one answer recorded, filled once every spot is taken. */
function answered(call: OpenCall, playerId: PlayerId, status: 'accepted' | 'declined'): OpenCall {
  function settle<Row extends { playerId: PlayerId; status: string }>(rows: Row[]) {
    const applications = rows.map((row) => (row.playerId === playerId ? { ...row, status } : row))
    const full = spotsLeft({ spots: call.spots, applications }) === 0
    return { applications, status: full ? ('filled' as const) : call.status }
  }
  switch (call.kind) {
    case 'session':
      return { ...call, ...settle(call.applications) }
    case 'competitionTeam':
      return { ...call, ...settle(call.applications) }
    case 'competitionEntry':
      return { ...call, ...settle(call.applications) }
  }
}

/**
 * Give up a request or a place booked through a call: the application is
 * withdrawn, the spot opens again and a booked attendance becomes an "out".
 */
function release(ctx: Context, call: PlayerCall, playerId: PlayerId): void {
  const applications = call.applications.map((row) =>
    row.playerId === playerId ? { ...row, status: 'withdrawn' as const, at: ctx.now } : row,
  )
  /* A filled call opens again only if this freed a spot: withdrawing a request frees none. */
  const reopens = call.status === 'filled' && spotsLeft({ spots: call.spots, applications }) > 0
  ctx.db.put('openCalls', { ...call, applications, status: reopens ? 'open' : call.status })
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

/** A price only a call that hires takes, and only when it differs from the offer. */
function askedPrice(call: OpenCall, asks: Centavos | undefined): Centavos | undefined {
  if (asks === undefined) return undefined
  if (call.kind !== 'session' || !takesPrice(call)) refuse('invalid', 'This call takes no price')
  return asks === call.pays ? undefined : asks
}

function adminCount(ctx: Context, groupId: GroupId): number {
  return membershipsOf(ctx.db).filter((row) => row.groupId === groupId && inCharge(ctx.db, row))
    .length
}

/* ---------------------------------- Media ---------------------------------- */

/** The group a pelada or championship belongs to. A championship with no group takes no media. */
function mediaGroup(ctx: Context, context: MediaContext): GroupId {
  if (context.kind === 'session') {
    return found(ctx.db.get('sessions', context.sessionId), 'Session').groupId
  }
  const competition = found(ctx.db.get('competitions', context.competitionId), 'Competition')
  return competition.groupId ?? refuse('forbidden', 'This championship has no group')
}

/** A file uploaded to this group, of the kind asked, and on no other media item. */
function mediaFileOf(
  ctx: Context,
  groupId: GroupId,
  fileId: MediaFileId,
  kind: 'image' | 'video',
): void {
  const file = found(ctx.db.get('mediaFiles', fileId), 'Media file')
  if (!sameFileOwner(file.owner, { kind: 'group', groupId })) {
    refuse('invalid', 'A file of another group')
  }
  if (isVideoType(file.contentType) !== (kind === 'video')) refuse('invalid', `Not a ${kind}`)
  const taken = ctx.db.rows('media').some((row) => filesOf(row.source).includes(fileId))
  if (taken) refuse('conflict', 'This file is already shown')
}

/** The match is of this pelada or championship, and every line named is a line of play of it. */
function mediaMatchOf(ctx: Context, context: MediaContext, link: MediaMatch): void {
  const match = found(ctx.db.get('matches', link.matchId), 'Match')
  if (!sameMediaContext(mediaContextOf(match), context)) {
    refuse('invalid', 'A match of somewhere else')
  }
  const events = ctx.db.rows('matchEvents').filter((event) => event.matchId === match.id)
  for (const line of link.lines) {
    if (lineNow(events, line.eventId) === undefined) refuse('invalid', 'Not a line of this match')
  }
}

/** Everyone named exists and may be named: never a minor. */
function mediaPlayersOf(ctx: Context, players: readonly PlayerId[]): void {
  for (const id of players) {
    const player = found(ctx.db.get('players', id), 'Player')
    if (!mayBeTagged(player, ctx.now)) refuse('invalid', 'A minor is never named in media')
  }
}

/** A media item the actor may change: theirs, or any for an organizer. */
function editableMedia(ctx: Context, mediaId: MediaId): Media {
  const media = found(ctx.db.get('media', mediaId), 'Media')
  const actor = actingIn(ctx, media.groupId)
  if (!mayEditMedia(standingOf(ctx, media.groupId, signedIn(ctx)), actor, media)) {
    refuse('forbidden', 'Not your media')
  }
  return media
}

function editableNote(ctx: Context, noteId: MediaNoteId): { note: MediaNote; media: Media } {
  const note = found(ctx.db.get('mediaNotes', noteId), 'Note')
  const media = found(ctx.db.get('media', note.mediaId), 'Media')
  const actor = actingIn(ctx, media.groupId)
  if (!mayEditNote(standingOf(ctx, media.groupId, signedIn(ctx)), actor, note)) {
    refuse('forbidden', 'Not your note')
  }
  return { note, media }
}

/** A note's times fall inside its video, and a photo's note has none. */
function noteFits(
  media: Media,
  span: { from?: number | undefined; until?: number | undefined },
): void {
  if (media.source.kind === 'image') {
    if (span.from !== undefined || span.until !== undefined) {
      refuse('invalid', 'A photo has no time')
    }
    return
  }
  const { durationMs } = media.source
  if ((span.from ?? 0) > durationMs || (span.until ?? 0) > durationMs) {
    refuse('invalid', 'Past the end of the video')
  }
  if (!spanIsOrdered(span)) refuse('invalid', 'A note ends after it starts')
}

const handlers: { [Name in CommandName]: Handler<Name> } = {
  addMedia(ctx, input) {
    const groupId = mediaGroup(ctx, input.context)
    const actor = allow(ctx, groupId, 'media.add')
    if (ctx.db.get('media', input.mediaId)) refuse('conflict', 'This media id is taken')
    mediaFileOf(ctx, groupId, input.source.fileId, input.source.kind)
    if (input.source.kind === 'video') mediaFileOf(ctx, groupId, input.source.posterId, 'image')
    if (input.match !== undefined) mediaMatchOf(ctx, input.context, input.match)
    mediaPlayersOf(ctx, input.players)
    const { mediaId, ...rest } = input
    ctx.db.put('media', { ...rest, id: mediaId, groupId, addedBy: actor, addedAt: ctx.now })
  },

  editMedia(ctx, input) {
    const media = editableMedia(ctx, input.mediaId)
    if (input.match !== undefined && input.match !== null) {
      mediaMatchOf(ctx, media.context, input.match)
    }
    if (input.players !== undefined) mediaPlayersOf(ctx, input.players)
    const { title, description, match, players } = input
    const next: Media = { ...media, ...(players === undefined ? {} : { players }) }
    if (title === null) delete next.title
    else if (title !== undefined) next.title = title
    if (description === null) delete next.description
    else if (description !== undefined) next.description = description
    if (match === null) delete next.match
    else if (match !== undefined) next.match = match
    ctx.db.put('media', next)
  },

  removeMedia(ctx, input) {
    const media = editableMedia(ctx, input.mediaId)
    if (media.removedAt === undefined) ctx.db.put('media', { ...media, removedAt: ctx.now })
  },

  restoreMedia(ctx, input) {
    const media = { ...editableMedia(ctx, input.mediaId) }
    delete media.removedAt
    ctx.db.put('media', media)
  },

  addMediaNote(ctx, input) {
    const media = found(ctx.db.get('media', input.mediaId), 'Media')
    const actor = allow(ctx, media.groupId, 'media.add')
    if (media.removedAt !== undefined) refuse('conflict', 'This media was taken down')
    if (ctx.db.get('mediaNotes', input.noteId)) refuse('conflict', 'This note id is taken')
    noteFits(media, input)
    const { noteId, ...note } = input
    ctx.db.put('mediaNotes', { ...note, id: noteId, author: actor, at: ctx.now })
  },

  editMediaNote(ctx, input) {
    const { note, media } = editableNote(ctx, input.noteId)
    const { from, until, x, y, text } = input
    const next: MediaNote = { ...note }
    if (x !== undefined) next.x = x
    if (y !== undefined) next.y = y
    if (text !== undefined) next.text = text
    if (from === null) delete next.from
    else if (from !== undefined) next.from = from
    if (until === null) delete next.until
    else if (until !== undefined) next.until = until
    noteFits(media, next)
    ctx.db.put('mediaNotes', next)
  },

  removeMediaNote(ctx, input) {
    const { note } = editableNote(ctx, input.noteId)
    if (note.removedAt === undefined) ctx.db.put('mediaNotes', { ...note, removedAt: ctx.now })
  },

  restoreMediaNote(ctx, input) {
    const note = { ...editableNote(ctx, input.noteId).note }
    delete note.removedAt
    ctx.db.put('mediaNotes', note)
  },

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
    const membership = found(membershipById(ctx.db, input.membershipId), 'Member')
    allow(ctx, membership.groupId, 'roster.edit')
    if (inCharge(ctx.db, membership) && adminCount(ctx, membership.groupId) === 1) {
      refuse('conflict', 'A group needs at least one organizer')
    }
    /*
     * The Player and their history stay: only the membership ends, on this
     * day, and it can be put back.
     */
    endMembership(ctx.db, membership, ctx.now)
  },

  restoreMember(ctx, input) {
    const departure = found(departureOf(ctx.db, input.membershipId), 'Removed member')
    allow(ctx, departure.groupId, 'roster.edit')
    const back = membershipsOf(ctx.db).some(
      (row) => row.groupId === departure.groupId && row.playerId === departure.playerId,
    )
    if (back) refuse('conflict', 'Already in this group')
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
    if (player.personId === undefined) refuse('conflict', 'Nobody is linked to this player')
    /*
     * The account's own profile from before Person and Player shares its id
     * with the Person: it is theirs by the account itself, not by a link
     * anyone made, so it is not unlinked (docs/design/person-player.md,
     * section 2.5). Leaving the group is how that ends.
     */
    if (sameId(player.id, player.personId)) refuse('conflict', 'This is their own profile')
    const personId = player.personId
    const by = personId === actor ? undefined : allow(ctx, groupId, 'roster.edit')
    if (by !== undefined && !organizerMayUnlink(player.linkedAt, ctx.now)) {
      refuse('forbidden', 'Only the person may end a link after 30 days')
    }
    if (player.standing?.kind === 'member' && player.standing.role === 'admin') {
      if (adminCount(ctx, groupId) === 1) refuse('conflict', 'A group needs at least one organizer')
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
    if (membership.role === 'admin') refuse('conflict', 'Already an organizer of this group')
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
      refuse('conflict', 'A person holds this player')
    }
    if (player.forgotten !== undefined) refuse('conflict', 'Already forgotten')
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
      refuse('conflict', 'A request to erase this account is waiting')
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
      refuse('conflict', 'A request to erase this account is already waiting')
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
      refuse('conflict', `Only organizer of ${alone.join(', ')}: hand it over or delete it first`)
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
    if (request.id !== input.erasureId) refuse('conflict', 'Another request is waiting')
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
    const request = person.erasure ?? refuse('conflict', 'No request to erase this person')
    if (request.id !== input.erasureId) refuse('conflict', 'Another request is waiting')
    if (input.early !== true && Date.parse(ctx.now) < Date.parse(request.dueAt)) {
      refuse('conflict', 'The grace has not ended')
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
    for (const call of ctx.db.rows('openCalls')) {
      const open = call.applications.some(
        (application) =>
          selves.has(application.playerId) &&
          (application.status === 'pending' || application.status === 'invited'),
      )
      if (!open) continue
      ctx.db.put('openCalls', withoutPendingOf(call, selves))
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
    const membership = found(membershipById(ctx.db, input.membershipId), 'Member')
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
      const membership = found(membershipById(ctx.db, entry.membershipId), 'Member')
      if (membership.groupId !== input.groupId) {
        refuse('invalid', 'Every member must be of the group')
      }
      refuseTakenId(ctx, 'attributeChanges', entry.changeId)
      return membership
    })
    if (new Set(input.entries.map((entry) => entry.changeId)).size !== input.entries.length) {
      refuse('conflict', 'This id is taken')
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
    const membership = found(membershipById(ctx.db, input.membershipId), 'Member')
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

  setGroupFees(ctx, input) {
    allow(ctx, input.groupId, 'ledger.edit')
    const group = found(ctx.db.get('groups', input.groupId), 'Group')
    ctx.db.put('groups', {
      ...group,
      ...(input.monthlyFee === undefined ? {} : { monthlyFee: input.monthlyFee }),
      ...(input.dropInFee === undefined ? {} : { dropInFee: input.dropInFee }),
    })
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
    if (!slots.success) refuse('conflict', 'A group keeps at least one usual day')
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

  createVenue(ctx, input) {
    const actor = personActing(ctx)
    if (ctx.db.get('venues', input.venueId)) refuse('conflict', 'Venue exists')
    refuseTakenId(ctx, 'venueChanges', input.changeId)
    ctx.db.put('venues', {
      id: input.venueId,
      name: input.name,
      neighborhood: input.neighborhood,
      city: input.city,
      ...(input.address === undefined ? {} : { address: input.address }),
      timeZone: 'America/Sao_Paulo',
      courts: input.courts,
      hours: [],
      amenities: [],
      contact: {},
      claim: { kind: 'unclaimed' },
      addedBy: actor,
      staff: [],
      rates: [],
      ...(input.location === undefined ? {} : { location: input.location }),
    })
    logVenueChange(ctx, { ...input, by: actor, kind: 'created' })
  },

  editVenue(ctx, input) {
    const { actor, venue } = editableVenue(ctx, input.venueId)
    refuseTakenId(ctx, 'venueChanges', input.changeId)
    const next: Venue = { ...venue }
    if (input.name !== undefined) next.name = input.name
    if (input.neighborhood !== undefined) next.neighborhood = input.neighborhood
    if (input.city !== undefined) next.city = input.city
    if (input.address === null) delete next.address
    else if (input.address !== undefined) next.address = input.address
    if (input.hours !== undefined) {
      next.hours = [...input.hours].sort((a, b) => a.weekday - b.weekday)
    }
    if (input.amenities !== undefined) next.amenities = [...new Set(input.amenities)]
    if (input.contact !== undefined) next.contact = input.contact
    if (input.location === null) delete next.location
    else if (input.location !== undefined) next.location = input.location
    ctx.db.put('venues', next)
    const kind: VenueChangeKind =
      input.location !== undefined
        ? 'location'
        : input.hours !== undefined
          ? 'hours'
          : input.amenities !== undefined
            ? 'amenities'
            : input.contact !== undefined
              ? 'contact'
              : 'details'
    logVenueChange(ctx, { ...input, by: actor, kind })
  },

  setVenueTimeZone(ctx, input) {
    const { actor, venue } = editableVenue(ctx, input.venueId)
    refuseTakenId(ctx, 'venueChanges', input.changeId)
    const was = venue.timeZone
    ctx.db.put('venues', { ...venue, timeZone: input.timeZone })
    /* Logged with the details: a kind of its own would be a new stored value an older build drops. */
    logVenueChange(ctx, { ...input, by: actor, kind: 'details' })
    if (was === input.timeZone) return
    /*
     * The venue's own holds still ahead were set for a day and time on its
     * clock: they keep them on the new one. What a group asked for keeps its
     * instant, as the group's days do; it sits in that group too, which this
     * command does not reach (C30.5). A price stays as it was asked: nothing
     * here moves money.
     */
    const now = Date.parse(ctx.now)
    for (const booking of ctx.db.rows('bookings')) {
      if (booking.venueId !== venue.id || booking.groupId !== undefined) continue
      const startsAt = Date.parse(booking.startsAt)
      if (startsAt <= now) continue
      const moved = sameWallClock(startsAt, was, input.timeZone)
      const shift = moved - startsAt
      ctx.db.put('bookings', {
        ...booking,
        startsAt: Instant.parse(new Date(moved).toISOString()),
        endsAt: Instant.parse(new Date(Date.parse(booking.endsAt) + shift).toISOString()),
      })
    }
  },

  setCourt(ctx, input) {
    const { actor, venue } = editableVenue(ctx, input.venueId)
    refuseTakenId(ctx, 'venueChanges', input.changeId)
    const known = venue.courts.some((court) => court.id === input.court.id)
    const courts = known
      ? venue.courts.map((court) => (court.id === input.court.id ? input.court : court))
      : [...venue.courts, input.court]
    ctx.db.put('venues', { ...venue, courts })
    logVenueChange(ctx, { ...input, by: actor, kind: 'court', courtId: input.court.id })
  },

  removeCourt(ctx, input) {
    const { actor, venue } = editableVenue(ctx, input.venueId)
    refuseTakenId(ctx, 'venueChanges', input.changeId)
    found(
      venue.courts.find((court) => court.id === input.courtId),
      'Court',
    )
    if (venue.courts.length === 1) refuse('conflict', 'A venue keeps at least one court')
    /* A court that something points at stays: its sessions and games would lose their place. */
    if (probesOf(ctx).courtInUse(input.courtId)) refuse('conflict', 'This court is in use')
    const held = ctx.db
      .rows('bookings')
      .some((booking) => booking.courtId === input.courtId && holdsCourt(booking))
    if (held) refuse('conflict', 'This court is booked')
    /* Its prices would price nothing, and adding the court again would not bring them back. */
    if (venue.rates.some((rate) => rate.courtId === input.courtId)) {
      refuse('conflict', 'This court has prices of its own')
    }
    ctx.db.put('venues', {
      ...venue,
      courts: venue.courts.filter((court) => court.id !== input.courtId),
    })
    logVenueChange(ctx, { ...input, by: actor, kind: 'courtRemoved' })
  },

  setVenueStaff(ctx, input) {
    const { actor, venue } = editableVenue(ctx, input.venueId)
    refuseTakenId(ctx, 'venueChanges', input.changeId)
    const known = venue.staff.some((row) => row.id === input.staff.id)
    if (!known && venue.staff.length >= maxStaff) refuse('conflict', 'Too many people')
    const staff = known
      ? venue.staff.map((row) => (row.id === input.staff.id ? input.staff : row))
      : [...venue.staff, input.staff]
    ctx.db.put('venues', { ...venue, staff })
    logVenueChange(ctx, { ...input, by: actor, kind: 'staff' })
  },

  removeVenueStaff(ctx, input) {
    const { actor, venue } = editableVenue(ctx, input.venueId)
    refuseTakenId(ctx, 'venueChanges', input.changeId)
    found(
      venue.staff.find((row) => row.id === input.staffId),
      'Staff',
    )
    ctx.db.put('venues', {
      ...venue,
      staff: venue.staff.filter((row) => row.id !== input.staffId),
    })
    logVenueChange(ctx, { ...input, by: actor, kind: 'staff' })
  },

  setCourtRate(ctx, input) {
    const { actor, venue } = editableVenue(ctx, input.venueId)
    refuseTakenId(ctx, 'venueChanges', input.changeId)
    const { rate } = input
    if (rate.courtId !== undefined && !venue.courts.some((court) => court.id === rate.courtId)) {
      refuse('invalid', 'Not a court of this venue')
    }
    const known = venue.rates.some((row) => row.id === rate.id)
    if (!known && venue.rates.length >= maxRates) refuse('conflict', 'Too many prices')
    const rates = known
      ? venue.rates.map((row) => (row.id === rate.id ? rate : row))
      : [...venue.rates, rate]
    ctx.db.put('venues', { ...venue, rates })
    logVenueChange(ctx, { ...input, by: actor, kind: 'pricing' })
  },

  removeCourtRate(ctx, input) {
    const { actor, venue } = editableVenue(ctx, input.venueId)
    refuseTakenId(ctx, 'venueChanges', input.changeId)
    found(
      venue.rates.find((row) => row.id === input.rateId),
      'Rate',
    )
    ctx.db.put('venues', {
      ...venue,
      rates: venue.rates.filter((row) => row.id !== input.rateId),
    })
    logVenueChange(ctx, { ...input, by: actor, kind: 'pricing' })
  },

  addClubManager(ctx, input) {
    const actor = personActing(ctx)
    const club = found(ctx.db.get('clubs', input.clubId), 'Club')
    if (!club.managers.includes(actor)) refuse('forbidden', 'Not a manager of this club')
    found(ctx.db.get('players', input.playerId), 'Player')
    if (club.managers.includes(input.playerId)) return
    ctx.db.put('clubs', { ...club, managers: [...club.managers, input.playerId] })
  },

  removeClubManager(ctx, input) {
    const actor = personActing(ctx)
    const club = found(ctx.db.get('clubs', input.clubId), 'Club')
    if (!club.managers.includes(actor)) refuse('forbidden', 'Not a manager of this club')
    const [first, ...others] = club.managers.filter((id) => id !== input.playerId)
    if (first === undefined) refuse('conflict', 'A club keeps at least one manager')
    ctx.db.put('clubs', { ...club, managers: [first, ...others] })
  },

  requestBooking(ctx, input) {
    const actor = personActing(ctx)
    bookingsOpen(ctx)
    const venue = found(ctx.db.get('venues', input.venueId), 'Venue')
    checkPlace(ctx, input.venueId, input.courtId)
    const manages = managesVenue(venue, reachOf(ctx, actor).managerOf)
    const { purpose, groupId } = input
    if (groupId === undefined) {
      /* A hold with no group is the venue's own. */
      if (!manages) refuse('forbidden', 'Only the venue holds a court for itself')
      if (purpose.kind !== 'other')
        refuse('invalid', 'A hold of the venue is for nothing of a group')
    } else {
      allow(ctx, groupId, 'session.manage')
      if (purpose.kind === 'session') {
        const session = found(ctx.db.get('sessions', purpose.sessionId), 'Session')
        if (session.groupId !== groupId) refuse('invalid', 'A pelada of another group')
      }
      if (purpose.kind === 'competition') {
        const competition = found(ctx.db.get('competitions', purpose.competitionId), 'Competition')
        if (competition.groupId !== groupId) refuse('invalid', 'A championship of another group')
      }
    }
    const taken: Booking[] = [...ctx.db.rows('bookings')]
    for (const span of input.spans) {
      const start = Date.parse(span.startsAt)
      const end = Date.parse(span.endsAt)
      if (ctx.db.get('bookings', span.bookingId)) refuse('conflict', 'This booking id is taken')
      if (spanProblem(start, end) !== undefined) refuse('invalid', 'Not a span a court is held for')
      if (bookingClash(taken, { courtId: input.courtId, start, end })) {
        refuse('conflict', 'The court is taken then')
      }
      /* Nobody answers at an unclaimed venue, and a manager needs no answer. */
      const stands = venue.claim.kind === 'unclaimed' || manages
      const booking: Booking = {
        id: span.bookingId,
        venueId: venue.id,
        courtId: input.courtId,
        startsAt: span.startsAt,
        endsAt: span.endsAt,
        ...(groupId === undefined ? {} : { groupId }),
        purpose,
        status: stands ? 'confirmed' : 'requested',
        price: priceOf(venue, input.courtId, start, end),
        ...(input.seriesId === undefined ? {} : { seriesId: input.seriesId }),
        requestedBy: actor,
        requestedAt: ctx.now,
        ...(stands && manages ? { decidedBy: actor, decidedAt: ctx.now } : {}),
      }
      taken.push(booking)
    }
    for (const booking of taken.slice(-input.spans.length)) ctx.db.put('bookings', booking)
  },

  decideBooking(ctx, input) {
    const actor = personActing(ctx)
    const booking = found(ctx.db.get('bookings', input.bookingId), 'Booking')
    const venue = found(ctx.db.get('venues', booking.venueId), 'Venue')
    if (!managesVenue(venue, reachOf(ctx, actor).managerOf)) {
      refuse('forbidden', 'Only the venue answers a booking')
    }
    if (booking.status !== 'requested') refuse('conflict', 'This booking was already answered')
    /* A no gives the court back, so a request never holds a venue while the area is closed. */
    if (input.decision === 'confirmed') bookingsOpen(ctx)
    ctx.db.put('bookings', {
      ...booking,
      status: input.decision,
      decidedBy: actor,
      decidedAt: ctx.now,
    })
  },

  cancelBooking(ctx, input) {
    const actor = personActing(ctx)
    const booking = found(ctx.db.get('bookings', input.bookingId), 'Booking')
    const venue = found(ctx.db.get('venues', booking.venueId), 'Venue')
    const reach = reachOf(ctx, actor)
    const allowed = mayCancelBooking(booking, {
      playerId: actor,
      manages: managesVenue(venue, reach.managerOf),
      adminOf: reach.adminOf.map((group) => group.id),
    })
    if (!allowed) refuse('forbidden', 'Not your booking to cancel')
    for (const row of input.following ? followingOf(ctx, booking) : [booking]) {
      ctx.db.put('bookings', { ...row, status: 'cancelled', decidedBy: actor, decidedAt: ctx.now })
    }
  },

  addVenueMedia(ctx, input) {
    const { actor } = editableVenue(ctx, input.venueId)
    if (ctx.db.get('venueMedia', input.mediaId)) refuse('conflict', 'This media id is taken')
    checkPlace(ctx, input.venueId, input.courtId)
    venueFileOf(ctx, input.venueId, input.source.fileId, input.source.kind)
    if (input.source.kind === 'video') {
      venueFileOf(ctx, input.venueId, input.source.posterId, 'image')
    }
    const { mediaId, ...rest } = input
    ctx.db.put('venueMedia', { ...rest, id: mediaId, addedBy: actor, addedAt: ctx.now })
  },

  editVenueMedia(ctx, input) {
    const media = editableVenueMedia(ctx, input.mediaId)
    const next: VenueMedia = { ...media }
    if (input.courtId === null) delete next.courtId
    else if (input.courtId !== undefined) {
      checkPlace(ctx, media.venueId, input.courtId)
      next.courtId = input.courtId
    }
    if (input.caption === null) delete next.caption
    else if (input.caption !== undefined) next.caption = input.caption
    ctx.db.put('venueMedia', next)
  },

  removeVenueMedia(ctx, input) {
    const media = editableVenueMedia(ctx, input.mediaId)
    if (media.removedAt === undefined) ctx.db.put('venueMedia', { ...media, removedAt: ctx.now })
  },

  restoreVenueMedia(ctx, input) {
    const media = { ...editableVenueMedia(ctx, input.mediaId) }
    delete media.removedAt
    ctx.db.put('venueMedia', media)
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
    if (code === undefined) refuse('conflict', 'This id is taken')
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
    if (inviteState(invite, ctx.now) !== 'open') refuse('conflict', 'This invite is closed')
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

  createSession(ctx, input) {
    allow(ctx, input.groupId, 'session.manage')
    refuseTakenId(ctx, 'sessions', input.sessionId)
    refuseIdThatIsAnAddress(ctx, input.sessionId)
    const {
      sessionId,
      courtId,
      places: asked,
      endsAt,
      durationMinutes: asDuration,
      ...session
    } = input
    checkPlace(ctx, input.venueId, courtId)
    /* The previous release says how long with an end: stored as the duration. */
    const fromEnd = endsAt === undefined ? undefined : minutesBetween(input.startsAt, endsAt)
    if (asDuration === undefined && endsAt !== undefined && fromEnd === undefined) {
      refuse('invalid', 'A pelada ends after it starts, within a day')
    }
    const durationMinutes = asDuration ?? fromEnd
    /* Checked as `setSessionPlaces` checks them, and stored the same way. */
    const main = matchPlaceAt(input.venueId, courtId)
    const places = { main, uses: asked ?? [] }
    checkUses(ctx, places.uses)
    checkInPlaces(ctx, places, main)
    const uses = storedUses(places)
    ctx.db.put('sessions', {
      ...session,
      ...(courtId === undefined ? {} : { courtId }),
      ...(uses.length === 0 ? {} : { places: uses }),
      ...(durationMinutes === undefined ? {} : { durationMinutes }),
      id: sessionId,
      status: 'scheduled',
    })
  },

  updateSession(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    if (session.status !== 'scheduled') refuse('conflict', 'Only a scheduled session can change')
    const { venueId, courtId, capacity: was, ...rest } = session
    const place = input.place ?? { venueId, courtId }
    if (input.place) checkPlace(ctx, place.venueId, place.courtId)
    /* `null` lifts the limit; absent keeps it. */
    const capacity = input.capacity === undefined ? was : (input.capacity ?? undefined)
    /* A new default court is in use where the places narrow its venue's courts. */
    const places = rest.places?.map((use) =>
      use.venueId === place.venueId &&
      place.courtId !== undefined &&
      use.courtIds.length > 0 &&
      !use.courtIds.includes(place.courtId)
        ? { ...use, courtIds: [...use.courtIds, place.courtId] }
        : use,
    )
    ctx.db.put('sessions', {
      ...rest,
      ...(places === undefined ? {} : { places }),
      venueId: place.venueId,
      ...(place.courtId === undefined ? {} : { courtId: place.courtId }),
      ...(input.startsAt === undefined ? {} : { startsAt: input.startsAt }),
      ...(capacity === undefined ? {} : { capacity }),
    })
  },

  setSessionTiming(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    if (session.status === 'cancelled') refuse('conflict', 'A cancelled session cannot change')
    const now = sessionTimingOf(session)
    if (
      now.startsAt !== input.before.startsAt ||
      now.durationMinutes !== input.before.durationMinutes
    ) {
      refuse('conflict', 'Someone changed when this day is')
    }
    ctx.db.put('sessions', withTiming(session, input.after))
  },

  /* The previous release's four times: compared as that release saw the row, stored as the pair. */
  setSessionTimes(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    if (session.status === 'cancelled') refuse('conflict', 'A cancelled session cannot change')
    const { before, after } = input
    const now = sessionTimesOf(session)
    if (
      now.startsAt !== before.startsAt ||
      now.endsAt !== before.endsAt ||
      now.startedAt !== before.startedAt ||
      now.endedAt !== before.endedAt
    ) {
      refuse('conflict', 'Someone changed these times')
    }
    const timing = timingOfTimes(after)
    /* That release shows no duration: an end it still says nothing of keeps the one stored. */
    const unsaid =
      timing.durationMinutes === null &&
      (after.startedAt === null ? after.endsAt === null : after.endedAt === null)
    ctx.db.put(
      'sessions',
      withTiming(session, {
        startsAt: timing.startsAt,
        durationMinutes: unsaid ? (session.durationMinutes ?? null) : timing.durationMinutes,
      }),
    )
  },

  renameSession(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    if (session.status === 'cancelled') refuse('conflict', 'A cancelled session cannot change')
    const next: typeof session = { ...session }
    if (input.name === null) delete next.name
    else next.name = input.name
    ctx.db.put('sessions', next)
  },

  setSessionAddress(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    /* A day called off may still lose its address, never gain one. */
    if (session.status === 'cancelled' && input.slug !== null) {
      refuse('conflict', 'A cancelled session cannot change')
    }
    const slug = input.slug === null ? null : checkedSlug(ctx, input.slug, session.id)
    ctx.db.put('sessions', withAddresses(session, slug))
  },

  setSessionDescription(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    if (session.status === 'cancelled') refuse('conflict', 'A cancelled session cannot change')
    const next: typeof session = { ...session }
    if (input.description === null) delete next.description
    else next.description = input.description
    ctx.db.put('sessions', next)
  },

  setSessionRules(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    if (session.status === 'cancelled') refuse('conflict', 'A cancelled session cannot change')
    const { capacity: was, rotation: rules, ...rest } = session
    /* `null` lifts the limit; absent keeps it. */
    const capacity = input.capacity === undefined ? was : (input.capacity ?? undefined)
    /* `null` returns the day to its group's rules; absent keeps what it has. */
    const rotation = input.rotation === undefined ? rules : (input.rotation ?? undefined)
    ctx.db.put('sessions', {
      ...rest,
      ...(input.playersPerTeam === undefined ? {} : { playersPerTeam: input.playersPerTeam }),
      ...(input.matchMinutes === undefined ? {} : { matchMinutes: input.matchMinutes }),
      ...(capacity === undefined ? {} : { capacity }),
      ...(rotation === undefined ? {} : { rotation }),
    })
  },

  setSessionPlaces(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    if (session.status === 'cancelled') refuse('conflict', 'A cancelled session cannot change')
    const now = sessionPlaces(session)
    const { before, after } = input
    if (
      !samePlace(matchPlaceAt(session.venueId, session.courtId), before.main) ||
      !sameUses(storedUses(now), storedUses({ main: before.main, uses: before.uses }))
    ) {
      refuse('conflict', 'Someone changed these places')
    }
    const moved = !samePlace(before.main, after.main)
    if (moved && session.status !== 'scheduled') {
      refuse('conflict', 'The default place changes only before the day')
    }
    checkUses(ctx, after.uses)
    const places = { main: after.main, uses: after.uses }
    /* The default court is one of the courts in use at the default venue. */
    checkInPlaces(ctx, places, after.main)
    const uses = storedUses(places)
    const next: Session = { ...session, venueId: after.main.venueId }
    if (after.main.courtId === undefined) delete next.courtId
    else next.courtId = after.main.courtId
    if (uses.length === 0) delete next.places
    else next.places = uses
    ctx.db.put('sessions', next)
  },

  saveTally(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    const recordedBy = allow(ctx, session.groupId, 'board.operate')
    if (session.status === 'cancelled') refuse('conflict', 'A cancelled session has no goals')
    if (ctx.db.get('tallies', input.tallyId)) refuse('conflict', 'This tally id is taken')
    mayPlay(
      ctx,
      session,
      input.scorers.map((row) => row.playerId),
    )
    const { tallyId, ...tally } = input
    ctx.db.put('tallies', { ...tally, id: tallyId, recordedBy })
  },

  cancelSession(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    if (session.status !== 'scheduled')
      refuse('conflict', 'Only a scheduled session can be cancelled')
    ctx.db.put('sessions', { ...session, status: 'cancelled' })
    releaseCourts(ctx, personActing(ctx), forSession(session.id))
  },

  /* Back on the schedule with its answers; the courts given back on cancelling are not taken again. */
  reinstateSession(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    if (session.status === 'scheduled') return
    if (session.status !== 'cancelled') refuse('conflict', 'Only a cancelled session is reinstated')
    ctx.db.put('sessions', { ...session, status: 'scheduled' })
  },

  answerSession(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    const group = found(ctx.db.get('groups', session.groupId), 'Group')
    const player = found(ctx.db.get('players', input.playerId), 'Player')
    const manages = can(standingOf(ctx, group.id, ctx.actor), 'session.manage')
    /*
     * Answers close when the day starts. An organizer still corrects the list
     * of a live or finished day (who really came), never a cancelled one.
     */
    if (session.status === 'cancelled' || (session.status !== 'scheduled' && !manages)) {
      refuse('conflict', 'This session no longer takes answers')
    }
    const standing = standingOf(ctx, group.id, input.playerId)
    if (standing === 'outsider') refuse('forbidden', 'Not a member of this group')

    const actsForSelf = isActor(ctx.db, ctx.actor, input.playerId)
    /*
     * Mock only: a request with no actor may answer for any unclaimed guest. The
     * real API binds a guest to the browser that joined (architecture.md 10).
     */
    const linkGuest = ctx.actor === undefined && !taken(player)
    if (!actsForSelf && !linkGuest && !manages) refuse('forbidden', 'Not your answer to give')

    const existing = ctx.db
      .rows('attendances')
      .find((row) => row.sessionId === session.id && row.playerId === input.playerId)
    if (existing?.answer === input.answer) return
    /* Their own row keeps its id; a first answer may not take another row's. */
    if (existing === undefined) refuseTakenId(ctx, 'attendances', input.attendanceId)
    /* "Out" from a booked place gives the booking up, and the call's spot opens again. */
    const booking =
      existing?.booked === undefined ? undefined : ctx.db.get('openCalls', existing.booked)
    if (input.answer === 'out' && booking !== undefined && isPlayerCall(booking)) {
      release(ctx, booking, input.playerId)
      return
    }

    if (input.answer === 'in' && (actsForSelf || manages)) {
      const decision = evaluateEntry(
        ruleForStanding(group.entryPolicy, standing),
        trustProfile(ctx, group.id, input.playerId),
      )
      if (!decision.allowed) {
        if (actsForSelf) refuse('forbidden', 'The group entry policy is not met')
        /* An admin answering for someone is the override: allowed, and logged. */
        ctx.db.put('overrides', {
          id: OverrideId.parse(ctx.newId()),
          groupId: group.id,
          sessionId: session.id,
          playerId: input.playerId,
          by: actingIn(ctx, group.id),
          at: ctx.now,
          unmet: decision.unmet.map((rule) => rule.kind),
        })
      }
    }

    ctx.db.put('attendances', {
      id: existing?.id ?? input.attendanceId,
      sessionId: session.id,
      playerId: input.playerId,
      answer: input.answer,
      /* Re-stamped on every change: dropping out and returning goes to the end of the line. */
      answeredAt: ctx.now,
      present: existing?.present ?? null,
    })
  },

  markPresence(ctx, input) {
    const attendance = found(ctx.db.get('attendances', input.attendanceId), 'Attendance')
    const session = found(ctx.db.get('sessions', attendance.sessionId), 'Session')
    allow(ctx, session.groupId, 'board.operate')
    ctx.db.put('attendances', { ...attendance, present: input.present })
  },

  startSession(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'board.operate')
    if (session.status === 'live') return
    if (session.status !== 'scheduled') refuse('conflict', 'This session cannot start')
    /* When the day is stays the organizers' word: a tap may come late (architecture.md 18). */
    ctx.db.put('sessions', { ...session, status: 'live' })
  },

  finishSession(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'board.operate')
    if (session.status === 'cancelled') refuse('conflict', 'A cancelled session cannot finish')
    const playing = ctx.db
      .rows('matches')
      .some(
        (match) =>
          match.status === 'live' &&
          match.context.kind === 'session' &&
          match.context.sessionId === session.id,
      )
    if (playing) refuse('conflict', 'End the match before the session')
    /* Every id is checked before the first write: the court's in `recordCourt`, its only write. */
    const hasPoll = ctx.db.rows('polls').some((poll) => poll.sessionId === session.id)
    if (!hasPoll) refuseTakenId(ctx, 'polls', input.pollId)
    /* The price set when the pelada was marked becomes its court expense, among those present. */
    if (can(standingOf(ctx, session.groupId, signedIn(ctx)), 'ledger.edit')) {
      recordCourt(ctx, session, actingIn(ctx, session.groupId), input.courtEntryId)
    }
    ctx.db.put('sessions', {
      ...session,
      status: 'finished',
    })
    if (!hasPoll) {
      /* 48 hours from the later of the day's end and now: a day finished late still gets its vote. */
      ctx.db.put('polls', {
        id: input.pollId,
        sessionId: session.id,
        kind: 'bestPlayer',
        status: 'open',
        ballots: [],
        closesAt: pollClosesAtOnOpen(session, ctx.now),
      })
    }
    /* A poll already there without a stored deadline, past the one its day gives: it closes in this same write. */
    closeDuePolls(ctx.db, ctx.now, { sessionId: session.id }, ctx.open.voiceCount)
  },

  /*
   * Played again, to add a match or put one right. No money moves and the poll stays as it is:
   * finishing again finds the court expense standing and the poll there, so writes neither twice.
   */
  reopenSession(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'board.operate')
    if (session.status === 'live') return
    if (session.status !== 'finished') refuse('conflict', 'Only a finished session reopens')
    ctx.db.put('sessions', { ...session, status: 'live' })
  },

  changeTeams(ctx, input) {
    /* Pictures are checked first: a team's picture is one of its group's files. */
    const sessionRow = ctx.db.get('sessions', input.sessionId)
    if (sessionRow) for (const change of input.changes) teamAvatar(ctx, sessionRow.groupId, change)

    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'board.operate')
    if (session.status === 'cancelled') refuse('conflict', 'A cancelled session has no teams')

    const after = new Map(
      ctx.db
        .rows('teams')
        .filter((team) => team.sessionId === session.id)
        .map((team) => [team.id, team]),
    )
    const joining: PlayerId[] = []
    for (const change of input.changes) {
      const row = ctx.db.get('teams', change.teamId)
      if (row && row.sessionId !== session.id) refuse('conflict', 'A team of another session')
      if (!sameBoardTeam(row ?? null, change.before)) {
        refuse('conflict', 'Someone changed this team')
      }
      if (change.after === null) {
        after.delete(change.teamId)
        continue
      }
      after.set(change.teamId, { ...change.after, sessionId: session.id })
      /* Only who joins is checked: a team emptied can be put back with whoever left the group. */
      const before = new Set(change.before ? squadOf(change.before.lineup) : [])
      joining.push(...squadOf(change.after.lineup).filter((id) => !before.has(id)))
    }
    /*
     * What stops two organizers from both accepting a suggestion at the same
     * time: each would add the same teams under new ids. A team added beside
     * one of the same name and colour is taken for that one twice. Only a
     * named team can be the same team twice: nameless ones are told apart by
     * their place, and past the palette they share colours on purpose.
     */
    const added = input.changes.flatMap((change) =>
      change.before === null && change.after !== null ? [change.after] : [],
    )
    const twice = added.some((team) =>
      [...after.values()].some(
        (other) =>
          other.id !== team.id &&
          team.name !== undefined &&
          other.name === team.name &&
          other.colours?.[0] === team.colours?.[0],
      ),
    )
    if (twice) refuse('conflict', 'This team is already on the board')
    if (after.size > maxBoardTeams) refuse('conflict', 'Too many teams')
    mayPlay(ctx, session, joining)

    /* Everything is checked: nothing above wrote. */
    for (const change of input.changes) {
      if (change.after === null) ctx.db.remove('teams', change.teamId)
      else ctx.db.put('teams', { ...change.after, sessionId: session.id })
    }
  },

  planNextMatch(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'board.operate')
    if (session.status === 'finished' || session.status === 'cancelled') {
      refuse('conflict', 'This session has no next match')
    }
    if (!sameNextPlan(ctx.db.get('nextMatches', session.id) ?? null, input.before)) {
      refuse('conflict', 'Someone changed the next match')
    }
    const { after } = input
    if (after !== null && after.sessionId !== session.id) {
      refuse('invalid', 'A plan of another session')
    }
    /* Read tolerantly when resolved, so nothing in it is checked against the day here. */
    if (after === null || isEmptyNextPlan(after)) ctx.db.remove('nextMatches', session.id)
    else ctx.db.put('nextMatches', after)
  },

  /* Team drafts (architecture.md section 18, "Team drafts"): sketches, so only who is named is checked. */
  createTeamDraft(ctx, input) {
    newDraft(ctx, { kind: 'session', sessionId: input.sessionId }, input)
  },

  createCompetitionTeamDraft(ctx, input) {
    newDraft(ctx, { kind: 'competition', competitionId: input.competitionId }, input)
  },

  changeTeamDraft(ctx, input) {
    const { draft, groupId } = standingDraft(ctx, input.draftId)
    for (const change of input.changes) teamAvatar(ctx, groupId, change)
    const teams = draftTeamsAfter(draft.teams, input.changes)
    if (teams === undefined) refuse('conflict', 'Someone changed this draft')
    if (teams.length > maxBoardTeams) refuse('conflict', 'Too many teams')
    /* Only who joins is checked, as on the board. */
    const joining = input.changes.flatMap((change) => {
      if (change.after === null) return []
      const before = new Set(change.before ? squadOf(change.before.lineup) : [])
      return squadOf(change.after.lineup).filter((id) => !before.has(id))
    })
    mayBeDrafted(ctx, draft.context, groupId, joining)
    ctx.db.put('teamDrafts', { ...draft, teams })
  },

  renameTeamDraft(ctx, input) {
    const { draft } = standingDraft(ctx, input.draftId)
    ctx.db.put('teamDrafts', namedDraft(draft, input.name))
  },

  removeTeamDraft(ctx, input) {
    const draft = found(ctx.db.get('teamDrafts', input.draftId), 'Draft')
    const { actor } = draftsAllowed(ctx, draft.context)
    /* Twice is once: a retry, or two organizers at the same time. */
    if (ctx.db.deletion('teamDraft', draft.id)) return
    ctx.db.markDeleted({ kind: 'teamDraft', id: draft.id, by: actor, at: ctx.now })
  },

  restoreTeamDraft(ctx, input) {
    const draft = found(ctx.db.get('teamDrafts', input.draftId), 'Draft')
    draftsAllowed(ctx, draft.context)
    if (!ctx.db.deletion('teamDraft', draft.id)) return
    if (draftsOf(ctx, draft.context).length >= maxTeamDrafts) refuse('conflict', 'Too many drafts')
    ctx.db.unmarkDeleted('teamDraft', draft.id)
  },

  startSessionMatch(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'board.operate')
    if (session.status === 'finished') refuse('conflict', 'This session is over')
    newSessionMatch(ctx, session, input)
    const running = ctx.db
      .rows('matches')
      .some(
        (row) =>
          row.status === 'live' &&
          row.context.kind === 'session' &&
          row.context.sessionId === session.id,
      )
    if (running) refuse('conflict', 'A match is already being played')
    /* The rows are the device's own at the tap (`sessionMatchStarted`): a start made offline shows as stored. */
    const written = sessionMatchStarted(input, dayToStart(ctx, session))
    ctx.db.put('matches', written.match)
    if (written.session) ctx.db.put('sessions', written.session)
    for (const team of written.teams) ctx.db.put('teams', team)
    /* The plan described this match: it never applies twice. */
    ctx.db.remove('nextMatches', session.id)
  },

  recordMatch(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    const recordedBy = allow(ctx, session.groupId, 'board.operate')
    const match = newSessionMatch(ctx, session, input)
    /* In the log's shape and meaning, whichever shape an older build sent (C30.4). */
    const goals = input.goals.map((goal) => recordedGoalOf(goal, match))
    /* Everything is checked before the first write, so a refusal leaves no half match. */
    const ids = new Set<MatchEventId>()
    const scorers: PlayerId[] = []
    for (const goal of goals) {
      if (goal.teamId !== match.homeTeamId && goal.teamId !== match.awayTeamId) {
        refuse('invalid', 'A goal for a team that did not play')
      }
      if (ids.has(goal.eventId) || ctx.db.get('matchEvents', goal.eventId)) {
        refuse('conflict', 'This event id is taken')
      }
      ids.add(goal.eventId)
      const named = goal.type === 'goal' ? [goal.scorerId, goal.assistId] : [goal.playerId]
      for (const id of named) if (id !== undefined) scorers.push(id)
    }
    if (input.period === undefined && goals.some((goal) => goal.extraTime === true)) {
      refuse('invalid', 'A goal in extra time needs extra time')
    }
    /* Extra time, the shoot-out or the decider: checked here too, before any write. */
    for (const line of [input.period, input.shootout, input.decider]) {
      if (line === undefined) continue
      if (ids.has(line.eventId) || ctx.db.get('matchEvents', line.eventId)) {
        refuse('conflict', 'This event id is taken')
      }
      ids.add(line.eventId)
    }
    if (input.shootout !== undefined) checkShootout(ctx, match, input.shootout, ids)
    if (input.decider !== undefined) inMatch(match, input.decider.teamId)
    for (const kick of input.shootout?.kicks ?? []) {
      if (kick.takerId !== undefined) scorers.push(kick.takerId)
      if (kick.keeperId !== undefined) scorers.push(kick.keeperId)
    }
    mayPlay(ctx, session, scorers)
    /* No start time: nobody ran a clock, so nothing here can invent minutes. */
    ctx.db.put('matches', { ...match, status: 'finished', endedAt: input.at })
    goals.forEach(({ eventId, ...goal }, seq) => {
      ctx.db.put('matchEvents', {
        ...goal,
        id: eventId,
        matchId: match.id,
        at: input.at,
        seq,
        recordedBy,
        source: 'admin',
        status: 'official',
      })
    })
    /* After the goals, each with the next `seq`: extra time, then the shoot-out and its kicks, or the decider. */
    let seq = goals.length
    function lineBase(id: MatchEventId) {
      const base = {
        id,
        matchId: match.id,
        at: input.at,
        seq,
        recordedBy,
        source: 'admin' as const,
        status: 'official' as const,
      }
      seq += 1
      return base
    }
    if (input.period !== undefined) {
      const { eventId, goldenGoal, untracked } = input.period
      ctx.db.put('matchEvents', {
        ...lineBase(eventId),
        type: 'period',
        period: 'extraTime',
        ...(goldenGoal === undefined ? {} : { goldenGoal }),
        ...(untracked === undefined ? {} : { untracked }),
      })
    }
    if (input.shootout !== undefined) {
      putShootout(ctx, lineBase(input.shootout.eventId), input.shootout)
    }
    if (input.decider !== undefined) {
      const { eventId, teamId, by } = input.decider
      ctx.db.put('matchEvents', {
        ...lineBase(eventId),
        type: 'decider',
        teamId,
        ...(by === undefined ? {} : { by }),
      })
    }
    if (input.keepAsTeams) teamsFollow(ctx, session, input.home, input.away)
  },

  restoreMatch(ctx, input) {
    const match = found(ctx.db.get('matches', input.matchId), 'Match')
    allowMatch(ctx, match)
    if (match.status !== 'discarded') return
    if (match.context.kind === 'competition') {
      const competition = found(
        ctx.db.get('competitions', match.context.competitionId),
        'Competition',
      )
      if (!matchEdits(competition, match, false).has('restore')) {
        refuse('conflict', 'This game cannot be restored')
      }
      /* Who it was between may no longer be in the competition. */
      planFits(ctx, competition, planOf(match))
      if (match.context.shelved) {
        const context = { ...match.context }
        delete context.shelved
        ctx.db.put('matches', { ...match, context, status: 'scheduled' })
        return
      }
    }
    const status =
      match.endedAt !== undefined
        ? 'finished'
        : match.startedAt !== undefined
          ? 'live'
          : 'scheduled'
    if (status === 'live') {
      refuseSecondLive(ctx, match)
      if (match.context.kind === 'session') {
        const session = found(ctx.db.get('sessions', match.context.sessionId), 'Session')
        if (session.status === 'finished') refuse('conflict', 'This session is over')
      }
    }
    ctx.db.put('matches', { ...match, status })
  },

  reopenMatch(ctx, input) {
    const match = found(ctx.db.get('matches', input.matchId), 'Match')
    allowMatch(ctx, match)
    if (match.context.kind !== 'session') refuse('conflict', 'Only a session match reopens')
    if (match.status === 'live') return
    if (match.status !== 'finished' || match.startedAt === undefined) {
      refuse('conflict', 'Only a match that was played live reopens')
    }
    const session = found(ctx.db.get('sessions', match.context.sessionId), 'Session')
    if (session.status !== 'live') refuse('conflict', 'This session is not being played')
    refuseSecondLive(ctx, match)
    const open: Match = { ...match, status: 'live' }
    delete open.endedAt
    ctx.db.put('matches', open)
  },

  discardMatch(ctx, input) {
    const match = found(ctx.db.get('matches', input.matchId), 'Match')
    allowMatch(ctx, match)
    if (match.context.kind === 'competition') {
      const competition = found(
        ctx.db.get('competitions', match.context.competitionId),
        'Competition',
      )
      if (!matchEdits(competition, match, played(ctx, match)).has('discard')) {
        refuse('conflict', 'This game cannot be discarded')
      }
    }
    ctx.db.put('matches', { ...match, status: 'discarded' })
  },

  resetGame(ctx, input) {
    const match = found(ctx.db.get('matches', input.matchId), 'Match')
    const recordedBy = allowMatch(ctx, match)
    if (match.context.kind !== 'competition') refuse('conflict', 'Only a championship game resets')
    const log = matchLog(ctx, match.id)
    if (!mayResetGame(match, log)) refuse('conflict', 'This game cannot be reset')
    /* Exactly the lines standing now: a line logged meanwhile would survive the reset. */
    const standing = new Set(resetTargets(log).map((event) => event.id))
    const named = new Set(input.voids.map((row) => row.targetId))
    if (
      named.size !== input.voids.length ||
      named.size !== standing.size ||
      [...named].some((id) => !standing.has(id))
    ) {
      refuse('conflict', 'Someone logged in this game meanwhile')
    }
    const ids = new Set(input.voids.map((row) => row.eventId))
    if (ids.size !== input.voids.length || [...ids].some((id) => ctx.db.get('matchEvents', id))) {
      refuse('conflict', 'This event id is taken')
    }
    /* Append-only: every line is voided, none deleted; the log keeps the game as it was. */
    const first = log.reduce((max, event) => Math.max(max, event.seq), -1) + 1
    input.voids.forEach((row, index) => {
      ctx.db.put('matchEvents', {
        id: row.eventId,
        matchId: match.id,
        at: input.at,
        seq: first + index,
        recordedBy,
        source: 'admin',
        status: 'official',
        type: 'void',
        targetId: row.targetId,
      })
    })
    const context = { ...match.context }
    delete context.sides
    const reset: Match = { ...match, context, status: 'scheduled' }
    delete reset.startedAt
    delete reset.endedAt
    ctx.db.put('matches', reset)
  },

  setMatchColours(ctx, input) {
    const match = found(ctx.db.get('matches', input.matchId), 'Match')
    allowMatch(ctx, match)
    if (match.status === 'discarded') refuse('conflict', 'This match was discarded')
    const sides = match.context.sides
    if (!sides) refuse('conflict', 'This match has no sides yet')
    const side = { ...sides[input.side] }
    if (input.colours === null) delete side.colours
    else side.colours = input.colours
    ctx.db.put('matches', {
      ...match,
      context: { ...match.context, sides: { ...sides, [input.side]: side } },
    })
  },

  setMatchTimes(ctx, input) {
    const match = found(ctx.db.get('matches', input.matchId), 'Match')
    allowMatch(ctx, match)
    if (match.status === 'discarded') refuse('conflict', 'This match was discarded')
    const now = matchTimesOf(match)
    const { before, after } = input
    if (
      now.scheduledAt !== before.scheduledAt ||
      now.scheduledEndAt !== before.scheduledEndAt ||
      now.startedAt !== before.startedAt ||
      now.endedAt !== before.endedAt
    ) {
      refuse('conflict', 'Someone changed these times')
    }
    if (match.context.kind === 'competition' && after.scheduledAt !== now.scheduledAt) {
      refuse('conflict', 'A championship game moves by its plan')
    }
    if (after.startedAt !== now.startedAt && match.status === 'scheduled') {
      refuse('conflict', 'A match that has not started has no real start')
    }
    if (after.endedAt !== null && match.status !== 'finished') {
      refuse('conflict', 'A match still being played has no end')
    }
    const next: Match = { ...match }
    delete next.scheduledAt
    delete next.scheduledEndAt
    delete next.startedAt
    delete next.endedAt
    if (after.scheduledAt !== null) next.scheduledAt = after.scheduledAt
    if (after.scheduledEndAt !== null) next.scheduledEndAt = after.scheduledEndAt
    if (after.startedAt !== null) next.startedAt = after.startedAt
    if (after.endedAt !== null) next.endedAt = after.endedAt
    /* A championship game dated by its start (`startMatch`) keeps that date on the corrected start. */
    if (datedAtStart(match) && after.startedAt !== null) next.scheduledAt = after.startedAt
    ctx.db.put('matches', next)
  },

  swapMatchSides(ctx, input) {
    const match = found(ctx.db.get('matches', input.matchId), 'Match')
    allowMatch(ctx, match)
    if (match.status === 'discarded') refuse('conflict', 'This match was discarded')
    const { context } = match
    if (context.kind !== 'session')
      refuse('invalid', 'A championship game changes sides by its plan')
    if (match.homeTeamId !== input.homeTeamId) refuse('conflict', 'Someone changed the sides')
    ctx.db.put('matches', {
      ...match,
      homeTeamId: match.awayTeamId,
      awayTeamId: match.homeTeamId,
      context: { ...context, sides: { home: context.sides.away, away: context.sides.home } },
    })
  },

  setMatchGoalLimit(ctx, input) {
    const match = found(ctx.db.get('matches', input.matchId), 'Match')
    allowMatch(ctx, match)
    if (match.status === 'discarded') refuse('conflict', 'This match was discarded')
    if (match.status === 'finished') refuse('conflict', 'This match is over')
    const { context } = match
    if (context.kind !== 'session') refuse('invalid', 'A championship game has no goal limit')
    if ((context.goalLimit ?? null) !== input.before) refuse('conflict', 'Someone changed it')
    const next = { ...context }
    if (input.after === null) delete next.goalLimit
    else next.goalLimit = input.after
    ctx.db.put('matches', { ...match, context: next })
  },

  setMatchPlace(ctx, input) {
    const match = found(ctx.db.get('matches', input.matchId), 'Match')
    allowMatch(ctx, match)
    if (match.status === 'discarded') refuse('conflict', 'This match was discarded')
    const { context } = match
    if (context.kind !== 'session') refuse('invalid', 'A championship game moves by its plan')
    const session = found(ctx.db.get('sessions', context.sessionId), 'Session')
    /* A pelada's game is placed by its day: no venue is looked up ([q]). */
    const now = placeOfMatch(match, session, [])
    if (!samePlace(now, input.before)) refuse('conflict', 'Someone moved this match')
    checkInPlaces(ctx, sessionPlaces(session), input.after)
    ctx.db.put('matches', { ...match, context: { ...context, place: input.after } })
  },

  correctLineups(ctx, input) {
    const match = found(ctx.db.get('matches', input.matchId), 'Match')
    const recordedBy = allowMatch(ctx, match)
    if (match.status === 'discarded') refuse('conflict', 'This match was discarded')
    if (!match.context.sides) refuse('conflict', 'This game has no lineups until it starts')
    const events = ctx.db.rows('matchEvents').filter((event) => event.matchId === match.id)

    const changed = new Map<TeamId, Lineup>()
    const ids = new Set<MatchEventId>()
    for (const { eventId, teamId, lineup, reinforcements } of input.changes) {
      inMatch(match, teamId)
      if (changed.has(teamId)) refuse('invalid', 'One change per side')
      const squad = new Set(squadOf(lineup))
      if (reinforcements?.some((id) => !squad.has(id))) {
        refuse('invalid', 'A reforco plays in the lineup')
      }
      if (ids.has(eventId) || ctx.db.get('matchEvents', eventId)) {
        refuse('conflict', 'This event id is taken')
      }
      changed.set(teamId, lineup)
      ids.add(eventId)
    }

    /* Validate the match as it will be, before the first write. */
    const home = found(sideStart(match, events, 'home'), 'Side')
    const away = found(sideStart(match, events, 'away'), 'Side')
    const nextHome = changed.get(home.id) ?? home.lineup
    const nextAway = changed.get(away.id) ?? away.lineup
    if (sharedPlayers(nextHome, nextAway).length > 0) {
      refuse('invalid', 'A player cannot be on both sides')
    }
    const before = new Set([...squadOf(home.lineup), ...squadOf(away.lineup)])
    const joining = [...squadOf(nextHome), ...squadOf(nextAway)].filter((id) => !before.has(id))
    if (match.context.kind === 'session') {
      mayPlay(ctx, found(ctx.db.get('sessions', match.context.sessionId), 'Session'), joining)
    } else {
      const competition = found(
        ctx.db.get('competitions', match.context.competitionId),
        'Competition',
      )
      mayPlayFor(ctx, competition, joining)
    }

    input.changes.forEach(({ eventId, teamId, lineup, reinforcements }, index) => {
      ctx.db.put('matchEvents', {
        id: eventId,
        matchId: match.id,
        at: input.at,
        seq: input.seq + index,
        recordedBy,
        source: 'admin',
        status: 'official',
        type: 'lineup',
        teamId,
        lineup,
        ...(reinforcements === undefined ? {} : { reinforcements }),
      })
    })
  },

  recordSubstitution(ctx, input) {
    const { match, base } = eventBase(ctx, input)
    inMatch(match, input.teamId)
    if (!match.context.sides) refuse('conflict', 'This game has no lineups until it starts')
    const { change } = input
    const events = ctx.db.rows('matchEvents').filter((event) => event.matchId === match.id)
    if (change.kind === 'arrange') {
      /* The same people on the pitch, one place each in the formation named. */
      const own = found(
        sideNow(match, events, input.teamId === match.homeTeamId ? 'home' : 'away'),
        'Side',
      )
      const there = change.slots.flatMap((id) => (id === null ? [] : [id]))
      const onPitch = startersOf(own.lineup)
      if (
        change.slots.length !== 1 + outfieldCount(change.formation) ||
        new Set(there).size !== there.length ||
        there.length !== onPitch.length ||
        there.some((id) => !onPitch.includes(id))
      ) {
        refuse('invalid', 'An arrangement holds exactly who is on the pitch')
      }
    }
    if (change.kind === 'swap' || change.kind === 'in' || change.kind === 'join') {
      const otherSide = input.teamId === match.homeTeamId ? 'away' : 'home'
      const other = found(sideNow(match, events, otherSide), 'Side')
      if (startersOf(other.lineup).includes(change.inId)) {
        refuse('invalid', 'That player is on the pitch for the other side')
      }
      if (match.context.kind === 'session') {
        const session = found(ctx.db.get('sessions', match.context.sessionId), 'Session')
        mayPlay(ctx, session, [change.inId])
      } else {
        const competition = found(
          ctx.db.get('competitions', match.context.competitionId),
          'Competition',
        )
        mayPlayFor(ctx, competition, [change.inId])
      }
    }
    ctx.db.put('matchEvents', {
      ...base,
      type: 'substitution',
      teamId: input.teamId,
      change,
      ...(input.minute === undefined ? {} : { minute: input.minute }),
    })
  },

  startMatch(ctx, input) {
    const match = found(ctx.db.get('matches', input.matchId), 'Match')
    allowMatch(ctx, match)
    /* Started already: two organizers tapping at once both see it start. */
    if (match.status === 'live') return
    if (match.status === 'finished') refuse('conflict', 'This match has finished')
    if (match.status === 'discarded') refuse('conflict', 'This match was discarded')
    if (match.context.kind === 'competition') {
      const competition = found(
        ctx.db.get('competitions', match.context.competitionId),
        'Competition',
      )
      /* Its two teams first: the people a game credits are theirs (`namedInGame`). */
      if (!gameReadiness(competition, match).ready) {
        refuse('conflict', 'Both teams of this game need people before it starts')
      }
      /*
       * A game started with no date, or postponed, takes its start as its date, so lists and
       * the schedule show it on the day it was played. The championship's dates are not
       * checked: they bound planning, and a start is a fact that is never refused.
       */
      const context = { ...match.context, sides: sidesOf(competition, match) }
      delete context.postponed
      ctx.db.put('matches', {
        ...match,
        context,
        status: 'live',
        startedAt: input.at,
        scheduledAt: match.scheduledAt ?? input.at,
      })
      return
    }
    ctx.db.put('matches', { ...match, status: 'live', startedAt: input.at })
  },

  /*
   * A level knockout game finishes too: a first leg may end level, and penalties can come after.
   * One that never started is refused: finishing it would write a 0-0 nobody played, with no
   * sides to say who was there. A result entered afterwards starts the game first.
   */
  finishMatch(ctx, input) {
    const match = found(ctx.db.get('matches', input.matchId), 'Match')
    allowMatch(ctx, match)
    if (match.status === 'finished') return
    if (match.status === 'scheduled') {
      refuse('conflict', 'This match has not started: start it, or record its result')
    }
    /* An end sent from a device that was offline must not bring back a game thrown away meanwhile. */
    if (match.status === 'discarded') refuse('conflict', 'This match was discarded')
    ctx.db.put('matches', { ...match, status: 'finished', endedAt: input.at })
  },

  recordDecider(ctx, input) {
    const { match, base } = eventBase(ctx, input)
    if (input.teamId !== match.homeTeamId && input.teamId !== match.awayTeamId) {
      refuse('invalid', 'The decider must be one of the two teams')
    }
    ctx.db.put('matchEvents', {
      ...base,
      type: 'decider',
      teamId: input.teamId,
      ...(input.by === undefined ? {} : { by: input.by }),
    })
  },

  recordGoal(ctx, input) {
    const { match, base } = eventBase(ctx, input)
    startedOnly(match)
    inMatch(match, input.teamId)
    namedInGame(ctx, match, [input.scorerId, input.assistId])
    ctx.db.put('matchEvents', {
      ...base,
      type: 'goal',
      teamId: input.teamId,
      ...(input.scorerId === undefined ? {} : { scorerId: input.scorerId }),
      ...(input.assistId === undefined ? {} : { assistId: input.assistId }),
      ...(input.penalty === undefined ? {} : { penalty: input.penalty }),
      ...(input.extraTime === undefined ? {} : { extraTime: input.extraTime }),
      ...(input.minute === undefined ? {} : { minute: input.minute }),
      ...(input.description === undefined ? {} : { description: input.description }),
    })
  },

  recordOwnGoal(ctx, input) {
    const { match, base } = eventBase(ctx, input)
    startedOnly(match)
    inMatch(match, input.teamId)
    namedInGame(ctx, match, [input.playerId])
    ctx.db.put('matchEvents', {
      ...base,
      type: 'ownGoal',
      teamId: input.teamId,
      ...(input.playerId === undefined ? {} : { playerId: input.playerId }),
      ...(input.extraTime === undefined ? {} : { extraTime: input.extraTime }),
      ...(input.minute === undefined ? {} : { minute: input.minute }),
      ...(input.description === undefined ? {} : { description: input.description }),
    })
  },

  recordMoment(ctx, input) {
    const { match, base } = eventBase(ctx, input)
    startedOnly(match)
    if (input.teamId !== undefined) inMatch(match, input.teamId)
    namedInGame(ctx, match, input.players)
    ctx.db.put('matchEvents', {
      ...base,
      type: 'moment',
      kind: input.kind,
      players: input.players,
      ...(input.teamId === undefined ? {} : { teamId: input.teamId }),
      ...(input.minute === undefined ? {} : { minute: input.minute }),
      ...(input.description === undefined ? {} : { description: input.description }),
    })
  },

  recordCard(ctx, input) {
    const { match, base } = eventBase(ctx, input)
    startedOnly(match)
    inMatch(match, input.teamId)
    namedInGame(ctx, match, [input.playerId])
    ctx.db.put('matchEvents', {
      ...base,
      type: 'card',
      teamId: input.teamId,
      playerId: input.playerId,
      card: input.card,
      ...(input.minute === undefined ? {} : { minute: input.minute }),
      ...(input.description === undefined ? {} : { description: input.description }),
    })
  },

  voidEvent(ctx, input) {
    const { base } = eventBase(ctx, input)
    const target = found(ctx.db.get('matchEvents', input.targetId), 'Event')
    /* Play, a W.O., a decider, extra time, a shoot-out or a kick can be taken back; claims have their own answers. */
    const voidable =
      isPlayEvent(target) ||
      target.type === 'walkover' ||
      target.type === 'decider' ||
      target.type === 'period' ||
      target.type === 'shootout' ||
      target.type === 'kick'
    if (target.matchId !== input.matchId || !voidable) {
      refuse('conflict', 'Not play of this match')
    }
    ctx.db.put('matchEvents', { ...base, type: 'void', targetId: input.targetId })
  },

  amendEvent(ctx, input) {
    const { match, base } = eventBase(ctx, input)
    const { content } = input
    if (content.teamId !== undefined) inMatch(match, content.teamId)
    const original = found(ctx.db.get('matchEvents', input.targetId), 'Event')
    if (
      original.matchId !== match.id ||
      !isPlayEvent(original) ||
      original.type === 'substitution' ||
      original.status !== 'official'
    ) {
      refuse('conflict', 'Only a line of play of this match can be amended')
    }
    if (ctx.db.get('matchEvents', input.replacementId)) refuse('conflict', 'This event id is taken')
    const replaced = ctx.db
      .rows('matchEvents')
      .some((event) => event.type === 'void' && event.targetId === original.id)
    /* Two edits of one line must not become two lines. */
    if (replaced) refuse('conflict', 'This line was already changed')
    /* A goal someone claimed stays a goal: turning it into something else would orphan the claim. */
    const claimed = ctx.db
      .rows('matchEvents')
      .some((event) => event.type === 'claim' && event.targetId === original.id)
    if (claimed && content.type !== 'goal') refuse('conflict', 'This goal has a claim on it')
    namedInGame(ctx, match, namedBy(content), namedBy(original))
    /* Append-only: void the line and append its new version in the same place. */
    ctx.db.put('matchEvents', { ...base, type: 'void', targetId: original.id })
    ctx.db.put('matchEvents', {
      ...base,
      ...content,
      id: input.replacementId,
      at: original.at,
      seq: original.seq,
    })
  },

  claimGoal(ctx, input) {
    const match = found(ctx.db.get('matches', input.matchId), 'Match')
    const claimant = actingInMatch(ctx, match)
    const goal = found(ctx.db.get('matchEvents', input.targetId), 'Goal')
    if (goal.type !== 'goal' || goal.matchId !== match.id)
      refuse('conflict', 'Not a goal of this match')
    if (goal.scorerId !== undefined) refuse('conflict', 'This goal already has a scorer')
    /* Only someone who played for the scoring team can say the goal was theirs. */
    const { played, atSession } = playedIn(ctx, match)
    const eligible = mayClaim({
      playerId: claimant,
      scoringSide: goal.teamId === match.homeTeamId ? played.home : played.away,
      atSession: atSession.includes(claimant),
    })
    if (!eligible) {
      refuse('forbidden', 'Only a player of the scoring team can claim this goal')
    }
    const events = ctx.db.rows('matchEvents').filter((event) => event.matchId === match.id)
    const open = claimsOf(events).some(
      (claim) => claim.event.targetId === goal.id && claim.state !== 'rejected',
    )
    if (open) refuse('conflict', 'This goal is already claimed')
    refuseTakenId(ctx, 'matchEvents', input.eventId)
    ctx.db.put('matchEvents', {
      id: input.eventId,
      matchId: match.id,
      at: input.at,
      seq: input.seq,
      recordedBy: claimant,
      source: 'claim',
      status: 'official',
      type: 'claim',
      targetId: goal.id,
      playerId: claimant,
    })
  },

  confirmClaim(ctx, input) {
    settleClaim(ctx, input, 'confirm')
  },

  rejectClaim(ctx, input) {
    settleClaim(ctx, input, 'reject')
  },

  createPool(ctx, input) {
    const { actor, access } = ledgerActor(ctx, input.groupId)
    if (!access.manage && !access.recordOwn) refuse('forbidden', 'Not allowed to create a rateio')
    if (ctx.db.get('pools', input.poolId)) refuse('conflict', 'This rateio id is taken')
    knownParties(ctx, input.groupId, input.members)
    ctx.db.put('pools', {
      id: input.poolId,
      groupId: input.groupId,
      name: input.name,
      members: input.members,
      createdBy: actor,
      createdAt: ctx.now,
    })
  },

  editPool(ctx, input) {
    const pool = found(ctx.db.get('pools', input.poolId), 'Rateio')
    const { actor, access } = ledgerActor(ctx, pool.groupId)
    if (!mayEditPool(access, actor, pool)) refuse('forbidden', 'Not allowed to edit this rateio')
    knownParties(ctx, pool.groupId, input.members)
    ctx.db.put('pools', { ...pool, name: input.name, members: input.members })
  },

  setLedgerSettings(ctx, input) {
    allow(ctx, input.groupId, 'ledger.edit')
    const group = found(ctx.db.get('groups', input.groupId), 'Group')
    ctx.db.put('groups', { ...group, ledger: input.settings })
  },

  registerPayment(ctx, input) {
    const { actor, access } = ledgerActor(ctx, input.groupId)
    /*
     * Mock of the provider's webhook: a player "paying by Pix" confirms their own
     * payment to the pot. With a real provider only the webhook can do this, so
     * where checks are not simulated (the real API) the payer's word is refused
     * and an organizer records what reached the pot.
     */
    const paysOwnPix = input.from === actor && input.to === 'pot' && input.method === 'pix'
    if (!mayRecordPayment(access, actor, input)) {
      if (!paysOwnPix) refuse('forbidden', 'Not allowed to record this payment')
      if (!ctx.simulatedChecks) {
        refuse('simulated', 'A payer cannot confirm their own Pix here: an organizer records it')
      }
    }
    refuseTakenId(ctx, 'ledger', input.entryId)
    checkPayment(ctx, input.groupId, input)
    if (input.replacesId !== undefined) {
      const target = found(ctx.db.get('ledger', input.replacesId), 'Entry')
      if (target.groupId !== input.groupId || target.kind !== 'payment') {
        refuse('invalid', 'Only a payment of this group can be edited')
      }
      if (target.settles !== undefined) refuse('invalid', 'A fee is marked paid, not edited')
      if (!mayAmend(access, actor, target)) refuse('forbidden', 'Not allowed to edit this payment')
      /* Compare-and-set: editing a version someone already replaced or reversed is refused. */
      if (supersededIds(groupLedger(ctx, input.groupId)).has(target.id)) {
        refuse('conflict', 'This payment was changed in the meantime')
      }
    }
    const { entryId, attachments, ...payment } = input
    ctx.db.put('ledger', {
      ...payment,
      id: entryId,
      at: ctx.now,
      recordedBy: actor,
      kind: 'payment',
      attachments: groupAttachments(ctx, input.groupId, attachments),
    })
  },

  claimPayment(ctx, input) {
    const { actor, access } = ledgerActor(ctx, input.groupId)
    if (!mayClaimPayment(access)) refuse('forbidden', 'Not a member of this group')
    refuseTakenId(ctx, 'paymentClaims', input.claimId)
    const { claimId, attachments, ...facts } = input
    checkPayment(ctx, input.groupId, { ...facts, from: actor, to: 'pot' })
    if (input.settles !== undefined) {
      if (claimedCharges(groupClaims(ctx, input.groupId)).has(input.settles)) {
        refuse('conflict', 'This fee already has a claim waiting')
      }
    }
    /* A receipt is the payer's own: never a file someone else uploaded. */
    for (const id of groupAttachments(ctx, input.groupId, attachments)) {
      if (ctx.db.get('attachments', id)?.uploadedBy !== actor) {
        refuse('invalid', 'A receipt the payer did not upload')
      }
    }
    ctx.db.put('paymentClaims', {
      ...facts,
      id: claimId,
      playerId: actor,
      attachments: [...(attachments ?? [])],
      at: ctx.now,
      state: 'pending',
    })
  },

  confirmPaymentClaim(ctx, input) {
    const claim = found(ctx.db.get('paymentClaims', input.claimId), 'Claim')
    const { actor, access } = ledgerActor(ctx, claim.groupId)
    if (!mayDecideClaim(access)) refuse('forbidden', 'Only an organizer confirms a payment')
    if (claim.state !== 'pending') refuse('conflict', 'This claim was already decided')
    refuseTakenId(ctx, 'ledger', input.entryId)
    /* Run again: the fee may have been marked paid or reversed since the claim. */
    checkPayment(ctx, claim.groupId, { ...claim, from: claim.playerId, to: 'pot' })
    ctx.db.put('ledger', {
      id: input.entryId,
      groupId: claim.groupId,
      at: ctx.now,
      recordedBy: actor,
      kind: 'payment',
      from: claim.playerId,
      to: 'pot',
      amount: claim.amount,
      ...(claim.method === undefined ? {} : { method: claim.method }),
      ...(claim.settles === undefined ? {} : { settles: claim.settles }),
      ...(claim.poolId === undefined ? {} : { poolId: claim.poolId }),
      ...(claim.sessionId === undefined ? {} : { sessionId: claim.sessionId }),
      ...(claim.competitionId === undefined ? {} : { competitionId: claim.competitionId }),
      ...(claim.note === undefined ? {} : { note: claim.note }),
      attachments: claim.attachments,
    })
    ctx.db.put('paymentClaims', {
      ...claim,
      state: 'confirmed',
      decidedBy: actor,
      decidedAt: ctx.now,
      entryId: input.entryId,
    })
  },

  refusePaymentClaim(ctx, input) {
    const claim = found(ctx.db.get('paymentClaims', input.claimId), 'Claim')
    const { actor, access } = ledgerActor(ctx, claim.groupId)
    if (!mayDecideClaim(access)) refuse('forbidden', 'Only an organizer refuses a payment')
    if (claim.state !== 'pending') refuse('conflict', 'This claim was already decided')
    ctx.db.put('paymentClaims', {
      ...claim,
      state: 'refused',
      decidedBy: actor,
      decidedAt: ctx.now,
      ...(input.reason === undefined ? {} : { reason: input.reason }),
    })
  },

  withdrawPaymentClaim(ctx, input) {
    const claim = found(ctx.db.get('paymentClaims', input.claimId), 'Claim')
    if (!isActor(ctx.db, signedIn(ctx), claim.playerId)) {
      refuse('forbidden', 'Only who made the claim takes it back')
    }
    if (claim.state !== 'pending') refuse('conflict', 'This claim was already decided')
    ctx.db.put('paymentClaims', { ...claim, state: 'withdrawn', decidedAt: ctx.now })
  },

  addCharge(ctx, input) {
    const actor = allow(ctx, input.groupId, 'ledger.edit')
    refuseTakenId(ctx, 'ledger', input.entryId)
    knownParties(ctx, input.groupId, [input.playerId])
    if (input.sessionId !== undefined) groupSession(ctx, input.groupId, input.sessionId)
    if (input.competitionId !== undefined) {
      ledgerCompetition(ctx, input.groupId, input.competitionId)
    }
    const { entryId, attachments, ...charge } = input
    ctx.db.put('ledger', {
      ...charge,
      id: entryId,
      at: ctx.now,
      recordedBy: actor,
      kind: 'charge',
      attachments: groupAttachments(ctx, input.groupId, attachments),
    })
  },

  recordExpense(ctx, input) {
    const { actor, access } = ledgerActor(ctx, input.groupId)
    const resolved = resolveSplit(input.amount, input.split)
    if ('problem' in resolved) refuse('invalid', `The split does not work: ${resolved.problem}`)
    if (!mayRecordExpense(access, actor, { paidBy: input.paidBy, shares: resolved.shares })) {
      refuse('forbidden', 'Not allowed to record this expense')
    }
    refuseTakenId(ctx, 'ledger', input.entryId)
    knownParties(ctx, input.groupId, [input.paidBy, ...resolved.shares.map((share) => share.party)])
    if (input.poolId !== undefined) {
      inPool(ctx, input.groupId, input.poolId, [
        input.paidBy,
        ...resolved.shares.map((share) => share.party),
      ])
    }
    if (input.sessionId !== undefined) groupSession(ctx, input.groupId, input.sessionId)
    if (input.competitionId !== undefined) {
      ledgerCompetition(ctx, input.groupId, input.competitionId)
    }
    if (input.replacesId !== undefined) {
      const target = found(ctx.db.get('ledger', input.replacesId), 'Entry')
      if (target.groupId !== input.groupId || target.kind !== 'expense') {
        refuse('invalid', 'Only an expense of this group can be edited')
      }
      if (!mayAmend(access, actor, target)) refuse('forbidden', 'Not allowed to edit this expense')
      /* Compare-and-set: editing a version someone already replaced or reversed is refused. */
      if (supersededIds(groupLedger(ctx, input.groupId)).has(target.id)) {
        refuse('conflict', 'This expense was changed in the meantime')
      }
    }
    const { entryId, split, attachments, ...expense } = input
    ctx.db.put('ledger', {
      ...expense,
      id: entryId,
      at: ctx.now,
      recordedBy: actor,
      kind: 'expense',
      method: split.method,
      shares: resolved.shares,
      attachments: groupAttachments(ctx, input.groupId, attachments),
    })
  },

  recordOpening(ctx, input) {
    allow(ctx, input.groupId, 'ledger.edit')
    /* Recorded as the organizer's Player in this group, as every ledger row names them. */
    const { actor, access } = ledgerActor(ctx, input.groupId)
    if (!mayRecordOpening(access)) refuse('forbidden', 'Only an organizer sets the opening balance')
    refuseTakenId(ctx, 'ledger', input.entryId)
    const ledger = groupLedger(ctx, input.groupId)
    const standing = standingOpening(ledger)
    if (input.replacesId === undefined) {
      /* One stands at a time: a second would count the same cash twice. */
      if (standing !== undefined) refuse('conflict', 'The caixa already has an opening balance')
    } else {
      const target = found(ctx.db.get('ledger', input.replacesId), 'Entry')
      if (target.groupId !== input.groupId || target.kind !== 'opening') {
        refuse('invalid', 'Only the opening balance of this group can be corrected')
      }
      /* Compare-and-set: correcting a version someone already replaced or reversed is refused. */
      if (supersededIds(ledger).has(target.id)) {
        refuse('conflict', 'The opening balance was changed in the meantime')
      }
    }
    const { entryId, attachments, ...opening } = input
    ctx.db.put('ledger', {
      ...opening,
      id: entryId,
      at: ctx.now,
      recordedBy: actor,
      kind: 'opening',
      attachments: groupAttachments(ctx, input.groupId, attachments),
    })
  },

  reverseEntry(ctx, input) {
    const target = found(ctx.db.get('ledger', input.targetId), 'Entry')
    const { actor, access } = ledgerActor(ctx, target.groupId)
    if (!mayAmend(access, actor, target)) refuse('forbidden', 'Not allowed to reverse this entry')
    refuseTakenId(ctx, 'ledger', input.entryId)
    if (target.kind === 'reversal') refuse('conflict', 'A reversal cannot be reversed')
    if (supersededIds(groupLedger(ctx, target.groupId)).has(target.id)) {
      refuse('conflict', 'This entry was already reversed or replaced')
    }
    ctx.db.put('ledger', {
      id: input.entryId,
      groupId: target.groupId,
      at: ctx.now,
      recordedBy: actor,
      kind: 'reversal',
      reversesId: target.id,
      attachments: [],
    })
  },

  chargeDropIns(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    const actor = allow(ctx, session.groupId, 'ledger.edit')
    const group = found(ctx.db.get('groups', session.groupId), 'Group')
    if (group.dropInFee <= 0) return
    const dropIns = new Set(
      membershipsOf(ctx.db)
        .filter((row) => row.groupId === group.id && billingOf(row) === 'dropIn')
        .map((row) => row.playerId),
    )
    const charged = new Set(
      effectiveEntries(groupLedger(ctx, group.id)).flatMap((entry) =>
        entry.kind === 'charge' && entry.sessionId === session.id ? [entry.playerId] : [],
      ),
    )
    for (const attendance of presentAt(ctx, session)) {
      if (!dropIns.has(attendance.playerId) || charged.has(attendance.playerId)) continue
      ctx.db.put('ledger', {
        id: LedgerEntryId.parse(ctx.newId()),
        groupId: group.id,
        playerId: attendance.playerId,
        at: ctx.now,
        recordedBy: actor,
        kind: 'charge',
        amount: group.dropInFee,
        reason: 'dropIn',
        sessionId: session.id,
        attachments: [],
      })
    }
  },

  chargeMonthly(ctx, input) {
    const actor = allow(ctx, input.groupId, 'ledger.edit')
    const group = found(ctx.db.get('groups', input.groupId), 'Group')
    if (group.monthlyFee <= 0) return
    /* A fee that was reversed can be charged again; one that stands, never twice. */
    const charged = new Set(
      effectiveEntries(groupLedger(ctx, group.id)).flatMap((entry) =>
        entry.kind === 'charge' && entry.reason === 'monthly' && entry.period === input.period
          ? [entry.playerId]
          : [],
      ),
    )
    for (const membership of membershipsOf(ctx.db)) {
      const owes = membership.groupId === group.id && billingOf(membership) === 'monthly'
      if (!owes || charged.has(membership.playerId)) continue
      ctx.db.put('ledger', {
        id: LedgerEntryId.parse(ctx.newId()),
        groupId: group.id,
        playerId: membership.playerId,
        at: ctx.now,
        recordedBy: actor,
        kind: 'charge',
        amount: group.monthlyFee,
        reason: 'monthly',
        period: input.period,
        attachments: [],
      })
    }
  },

  splitCourt(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    const actor = allow(ctx, session.groupId, 'ledger.edit')
    const outcome = recordCourt(ctx, session, actor, input.entryId)
    if (outcome === 'already') refuse('conflict', 'The court was already split for this session')
    if (outcome === 'nobody') refuse('conflict', 'Nobody was present to split the court')
  },

  castVote(ctx, input) {
    const poll = found(ctx.db.get('polls', input.pollId), 'Poll')
    if (poll.kind !== 'bestGoal') refuse('invalid', 'This poll takes a ranking')
    const session = found(ctx.db.get('sessions', poll.sessionId), 'Session')
    if (!pollTakesVotes(poll, session, ctx.now)) refuse('conflict', 'This poll is closed')
    /* Who may vote before who they are there: someone of another group has no Player in it. */
    if (!votesOnDay(ctx, session))
      refuse('forbidden', 'Only the group and who was hired for the day vote')
    const voter = actingIn(ctx, session.groupId)
    const others = poll.votes.filter((vote) => vote.voterId !== voter)
    ctx.db.put('polls', {
      ...poll,
      votes:
        input.choiceId === null
          ? others
          : [...others, { voterId: voter, choiceId: input.choiceId }],
    })
  },

  submitBallot(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    /* Who may vote before who they are there: someone of another group has no Player in it. */
    if (!votesOnDay(ctx, session))
      refuse('forbidden', 'Only the group and who was hired for the day vote')
    const voter = actingIn(ctx, session.groupId)
    if (session.status !== 'finished') refuse('conflict', 'The session has not finished')
    const existing = ctx.db
      .rows('polls')
      .find((poll) => poll.sessionId === session.id && poll.kind === 'bestPlayer')
    if (existing !== undefined && existing.id !== input.pollId) {
      refuse('conflict', 'The session already has a poll')
    }
    if (existing === undefined) refuseTakenId(ctx, 'polls', input.pollId)
    const poll =
      existing?.kind === 'bestPlayer'
        ? existing
        : {
            id: input.pollId,
            sessionId: session.id,
            kind: 'bestPlayer' as const,
            status: 'open' as const,
            ballots: [],
          }
    /* Past its deadline it is closed, whether or not the close is written yet. */
    if (!pollTakesVotes(poll, session, ctx.now)) refuse('conflict', 'This poll is closed')

    const there = whoWasThere(ctx, session.id)

    /* Organizers rank whether or not they played; players only a day they were at. */
    const voice =
      standingOf(ctx, session.groupId, signedIn(ctx)) === 'admin' ? 'organizer' : 'player'
    if (voice === 'player' && !there.has(voter)) {
      refuse('forbidden', 'Only who was at the session ranks it')
    }
    if (input.ranking.includes(voter)) refuse('invalid', 'You cannot rank yourself')
    if (input.ranking.some((playerId) => !there.has(playerId))) {
      refuse('invalid', 'Rank only who was at the session')
    }

    const others = poll.ballots.filter((ballot) => ballot.voterId !== voter)
    ctx.db.put('polls', {
      ...poll,
      ballots:
        input.ranking.length === 0
          ? others
          : [...others, { voterId: voter, voice, ranking: input.ranking, at: ctx.now }],
    })
  },

  closePoll(ctx, input) {
    const poll = found(ctx.db.get('polls', input.pollId), 'Poll')
    const session = found(ctx.db.get('sessions', poll.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    if (session.status !== 'finished') refuse('conflict', 'The session has not finished')
    if (poll.status === 'closed') return
    /* Counted from now on with the organizers the group has now (decision 68). */
    const voices =
      poll.kind === 'bestPlayer' && ctx.open.voiceCount
        ? voicesNow(ctx.db, session.groupId)
        : undefined
    ctx.db.put('polls', { ...poll, status: 'closed', ...(voices === undefined ? {} : { voices }) })
  },

  reviewPlayer(ctx, input) {
    const reviewer = actingIn(ctx, input.groupId)
    if (ctx.db.get('reviews', input.reviewId)) refuse('conflict', 'This review already exists')
    const player = found(ctx.db.get('players', input.playerId), 'Player')
    const standing = standingOf(ctx, input.groupId, signedIn(ctx))
    const about =
      input.about === undefined ? undefined : reviewAboutFacts(ctx, input.groupId, input.about)
    const refusal = reviewRefusal({
      reviewer: { id: reviewer, standing },
      player: {
        id: player.id,
        standing: standingOf(ctx, input.groupId, player.id),
        minor: isMinorOn(player, ctx.now),
      },
      /*
       * Only a player reviewer of an overall impression needs it, and it reads
       * every finished day: counted only then. A link checks both took part.
       */
      sharedSessions:
        standing === 'admin' || about !== undefined
          ? 0
          : sharedSessions(ctx, input.groupId, reviewer, player.id),
      ...(about === undefined ? {} : { about }),
    })
    if (refusal !== null) refuseReview(refusal)
    ctx.db.put('reviews', {
      id: input.reviewId,
      groupId: input.groupId,
      playerId: player.id,
      reviewerId: reviewer,
      at: ctx.now,
      ...(input.about === undefined ? {} : { about: input.about }),
      voice: standing === 'admin' ? 'organizer' : 'player',
      overall: input.overall,
      /* A review's overall is its own field: one sent inside its attributes is not kept. */
      attributes: without(input.attributes, ['overall']),
    })
  },

  withdrawReview(ctx, input) {
    const review = found(ctx.db.get('reviews', input.reviewId), 'Review')
    if (!isActor(ctx.db, signedIn(ctx), review.reviewerId)) {
      refuse('forbidden', 'Only its author takes a review back')
    }
    if (review.withdrawnAt !== undefined) return
    ctx.db.put('reviews', { ...review, withdrawnAt: ctx.now })
  },

  vouchFor(ctx, input) {
    /* Who may vouch first: an outsider has no Player there to act as, and is told why. */
    const standing = standingOf(ctx, input.groupId, signedIn(ctx))
    /* A guest cannot vouch: someone has to answer for them first. */
    if (standing !== 'admin' && standing !== 'member') refuse('forbidden', 'Only members vouch')
    const voucher = actingIn(ctx, input.groupId)
    if (voucher === input.playerId) refuse('forbidden', 'You cannot vouch for yourself')
    const already = ctx.db
      .rows('vouches')
      .some((vouch) => vouch.groupId === input.groupId && vouch.playerId === input.playerId)
    if (already) return
    refuseTakenId(ctx, 'vouches', input.vouchId)
    ctx.db.put('vouches', {
      id: input.vouchId,
      groupId: input.groupId,
      voucherId: voucher,
      playerId: input.playerId,
      at: ctx.now,
    })
  },

  claimProfile(ctx, input) {
    const player = found(ctx.db.get('players', input.playerId), 'Player')
    if (ctx.actor !== undefined && !isActor(ctx.db, ctx.actor, player.id)) {
      refuse('forbidden', 'Not your profile')
    }
    /* A Person's Player is theirs by its link (P2): its account is the Person's (P3c). */
    if (player.personId !== undefined) return
    if (player.erasureHold !== undefined) refuse('conflict', 'Someone is linked to this player')
    if (ctx.db.get('people', player.id) !== undefined) refuse('conflict', 'This id is taken')
    /*
     * A profile from before Person and Player shares its id with the person
     * who had it. Once they are erased, starting a Person here would bring
     * that id back for someone else: the group offers the Player instead.
     */
    if (idErased(ctx.db.rows('playerLinks'), player.id)) refuse('conflict', 'This id is taken')
    const person = personFrom(player)
    ctx.db.put('people', person)
    if (player.groupId === undefined) {
      /* A profile made for someone (by an operator) and in no group: it becomes the Person. */
      ctx.db.remove('players', player.id)
      return
    }
    /*
     * A Player of a group's (P2): claiming it starts the Person, with its id,
     * who it says they are and how they play, and links it (the account is
     * bound to that id by the API). The group keeps its names.
     */
    ctx.db.put('players', {
      ...without(player, [...identityTraits, ...playingTraits, 'code']),
      ...recordOfLinked(player),
      personId: person.id,
      linkedAt: ctx.now,
    })
    logLink(ctx, {
      kind: 'linked',
      groupId: player.groupId,
      playerId: player.id,
      personId: person.id,
      via: 'claim',
    })
  },

  verifyIdentity(ctx, input) {
    const actor = signedIn(ctx)
    if (!isActor(ctx.db, actor, input.playerId)) refuse('forbidden', 'Not your profile')
    /* It verifies nothing: no provider is connected, so only the prototype pretends. */
    if (!ctx.simulatedChecks) refuse('simulated', 'Identity verification is not available yet')
    /* We store the result of the check, never the document: on the Person, once there is one. */
    /* Only ever the Person's (P3c): every actor has one since P3b. */
    const person = found(personOf(ctx.db, actor), 'Person')
    ctx.db.put('people', { ...person, identityVerified: true })
  },

  openCall(ctx, input) {
    allow(ctx, input.groupId, 'call.manage')
    if (ctx.db.get('openCalls', input.callId)) refuse('conflict', 'This call id is taken')
    const base = {
      id: input.callId,
      groupId: input.groupId,
      policy: input.policy,
      status: 'open' as const,
      openedAt: ctx.now,
      spots: input.spots,
      ...(input.note === undefined ? {} : { note: input.note }),
    }
    switch (input.kind) {
      case 'session': {
        const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
        if (session.groupId !== input.groupId) refuse('invalid', 'Not a session of this group')
        if (session.status !== 'scheduled') refuse('conflict', 'This session is not ahead')
        ctx.db.put('openCalls', {
          ...base,
          kind: 'session',
          sessionId: input.sessionId,
          role: input.role,
          ...(input.pays === undefined ? {} : { pays: input.pays }),
          applications: [],
        })
        return
      }
      case 'competitionTeam': {
        const competition = groupCompetition(ctx, input.competitionId, input.groupId)
        if (!competition.teams.some((team) => team.id === input.teamId)) {
          refuse('invalid', 'Not a team of this championship')
        }
        ctx.db.put('openCalls', {
          ...base,
          kind: 'competitionTeam',
          competitionId: input.competitionId,
          teamId: input.teamId,
          role: input.role,
          applications: [],
        })
        return
      }
      case 'competitionEntry': {
        const competition = groupCompetition(ctx, input.competitionId, input.groupId)
        if (!mayAddTeams(competition, joinState(ctx, competition))) {
          refuse('conflict', 'No team can join this competition now')
        }
        ctx.db.put('openCalls', {
          ...base,
          kind: 'competitionEntry',
          competitionId: input.competitionId,
          applications: [],
        })
        return
      }
    }
  },

  closeCall(ctx, input) {
    const call = found(ctx.db.get('openCalls', input.callId), 'Call')
    allow(ctx, call.groupId, 'call.manage')
    ctx.db.put('openCalls', { ...call, status: 'closed' })
  },

  applyToCall(ctx, input) {
    const applicant = personActing(ctx)
    const call = found(ctx.db.get('openCalls', input.callId), 'Call')
    if (call.status !== 'open') refuse('conflict', 'This call is closed')
    const earlier = call.applications.find((application) => application.playerId === applicant)
    /* Someone who took their request back may ask again; any other answer stands. */
    if (earlier !== undefined && earlier.status !== 'withdrawn') return
    if (!callDecision(ctx, call, applicant).allowed) {
      refuse('forbidden', 'The call entry policy is not met')
    }
    if (call.kind === 'competitionEntry') {
      if (input.teamName === undefined) refuse('invalid', 'A team needs a name')
      if (input.asks !== undefined) refuse('invalid', 'This call takes no price')
      ctx.db.put('openCalls', {
        ...call,
        applications: [
          ...call.applications,
          { playerId: applicant, teamName: input.teamName, status: 'pending', at: ctx.now },
        ],
      })
      return
    }
    if (input.teamName !== undefined) refuse('invalid', 'This call is for players')
    const asks = askedPrice(call, input.asks)
    const application = {
      playerId: applicant,
      status: 'pending' as const,
      at: ctx.now,
      ...(asks === undefined ? {} : { asks }),
    }
    ctx.db.put('openCalls', {
      ...call,
      applications: [...call.applications.filter((row) => row.playerId !== applicant), application],
    })
  },

  decideApplication(ctx, input) {
    const call = found(ctx.db.get('openCalls', input.callId), 'Call')
    const actor = allow(ctx, call.groupId, 'call.manage')
    const application = found(
      call.applications.find((row) => row.playerId === input.playerId),
      'Application',
    )
    if (application.status === input.decision) return
    if (application.status !== 'pending') refuse('conflict', 'This application was answered')
    /* The organizer approves the price they saw: a request made again at another price is refused. */
    if (input.decision === 'accepted' && input.price !== undefined && call.kind === 'session') {
      const asked = call.applications.find((row) => row.playerId === input.playerId)
      if (asked && agreedPrice(call, asked) !== input.price) {
        refuse('conflict', 'The price changed since you saw it')
      }
    }
    if (input.decision === 'accepted') {
      if (spotsLeft(call) === 0) refuse('conflict', 'This call is full')
      /* Accepting is the admin's override: no policy check and no override logged. */
      if (call.kind === 'competitionEntry') {
        const team = call.applications.find((row) => row.playerId === input.playerId)
        if (team) admitTeam(ctx, call, team, input, actor)
      } else {
        admitPlayer(ctx, call, input.playerId, input, actor)
      }
    }
    ctx.db.put('openCalls', answered(call, input.playerId, input.decision))
  },

  inviteToCall(ctx, input) {
    const call = found(ctx.db.get('openCalls', input.callId), 'Call')
    const actor = allow(ctx, call.groupId, 'call.manage')
    if (!isPlayerCall(call)) refuse('invalid', 'A call for teams takes no invitations')
    if (call.status !== 'open') refuse('conflict', 'This call is closed')
    const player = found(ctx.db.get('players', input.playerId), 'Player')
    if (isMinorOn(player, ctx.now)) refuse('forbidden', 'Minors are never matched across groups')
    /* Being found is opt-in: only someone who said they are free can be asked. */
    const posted = ctx.db
      .rows('availabilities')
      .some((row) => row.playerId === player.id && availabilityOpen(row, ctx.now))
    if (!posted) refuse('forbidden', 'Only players who said they are free can be invited')
    if (call.applications.some((row) => row.playerId === player.id)) return
    ctx.db.put('openCalls', {
      ...call,
      applications: [
        ...call.applications,
        { playerId: player.id, status: 'invited', at: ctx.now, invitedBy: actor },
      ],
    })
  },

  answerInvitation(ctx, input) {
    const actor = personActing(ctx)
    const call = found(ctx.db.get('openCalls', input.callId), 'Call')
    if (!isPlayerCall(call)) refuse('invalid', 'A call for teams takes no invitations')
    const application = call.applications.find((row) => row.playerId === actor)
    if (application?.status !== 'invited') refuse('conflict', 'No invitation to answer')
    const asks = input.accept ? askedPrice(call, input.asks) : undefined
    if (asks !== undefined) {
      /* Yes at another price: nothing is booked, and the group answers the counter-offer. */
      ctx.db.put('openCalls', {
        ...call,
        applications: call.applications.map((row) =>
          row.playerId === actor ? { ...row, status: 'pending' as const, at: ctx.now, asks } : row,
        ),
      })
      return
    }
    if (input.accept) {
      if (call.status !== 'open' || spotsLeft(call) === 0) refuse('conflict', 'This call is full')
      admitPlayer(ctx, call, actor, input, application.invitedBy ?? actor)
    }
    ctx.db.put('openCalls', answered(call, actor, input.accept ? 'accepted' : 'declined'))
  },

  withdrawApplication(ctx, input) {
    const actor = personActing(ctx)
    const call = found(ctx.db.get('openCalls', input.callId), 'Call')
    if (!isPlayerCall(call)) refuse('invalid', 'A team leaves on the championship screen')
    const application = found(
      call.applications.find((row) => row.playerId === input.playerId),
      'Application',
    )
    if (application.status === 'withdrawn') return
    const self = actor === input.playerId
    const manages = can(standingOf(ctx, call.groupId, actor), 'call.manage')
    switch (application.status) {
      /* A request is the player's to take back; an invitation the organizers'. */
      case 'pending':
        if (!self) refuse('forbidden', 'Not yours to take back')
        break
      case 'invited':
        if (!manages) refuse('forbidden', 'Not yours to take back')
        break
      case 'declined':
        refuse('conflict', 'This answer was declined')
        break
      case 'accepted': {
        if (call.kind !== 'session') refuse('invalid', 'A roster changes on its own screen')
        if (!self && !manages) refuse('forbidden', 'Not yours to cancel')
        const session = found(ctx.db.get('sessions', call.sessionId), 'Session')
        if (session.status !== 'scheduled') refuse('conflict', 'This session already started')
        break
      }
    }
    release(ctx, call, input.playerId)
  },

  setContact(ctx, input) {
    const actor = personActing(ctx)
    /* How to reach someone is their Person's alone (design Appendix A). */
    const person = personOf(ctx.db, actor)
    const profile = person ?? found(ctx.db.get('players', actor), 'Player')
    if (isMinorOn(profile, ctx.now)) refuse('forbidden', 'Not asked of a minor')
    const { contact: before, ...rest } = profile
    const contact = { ...before, [input.channel]: input.entry ?? undefined }
    const filled = Object.values(contact).some((entry) => entry !== undefined)
    const next = filled ? { ...rest, contact } : rest
    if (person !== undefined) ctx.db.put('people', Person.parse(next))
    else ctx.db.put('players', Player.parse(next))
  },

  postAvailability(ctx, input) {
    const actor = personActing(ctx)
    const player = personOf(ctx.db, actor) ?? found(ctx.db.get('players', actor), 'Player')
    if (isMinorOn(player, ctx.now)) refuse('forbidden', 'Minors are never shown to the network')
    if (ctx.db.get('availabilities', input.availabilityId)) {
      refuse('conflict', 'This post id is taken')
    }
    /* One post per person: a new one replaces the last. */
    for (const row of ctx.db.rows('availabilities')) {
      if (row.playerId === actor && row.status === 'open') {
        ctx.db.put('availabilities', { ...row, status: 'withdrawn' })
      }
    }
    ctx.db.put('availabilities', {
      id: input.availabilityId,
      playerId: actor,
      role: input.role,
      weekdays: [...new Set(input.weekdays)].sort((a, b) => a - b),
      periods: DayPeriod.options.filter((period) => input.periods.includes(period)),
      area: input.area,
      ...(input.note === undefined ? {} : { note: input.note }),
      postedAt: ctx.now,
      until: Instant.parse(
        new Date(Date.parse(ctx.now) + availabilityDays * 24 * 60 * 60_000).toISOString(),
      ),
      status: 'open',
    })
  },

  withdrawAvailability(ctx, input) {
    const actor = personActing(ctx)
    const row = found(ctx.db.get('availabilities', input.availabilityId), 'Post')
    if (row.playerId !== actor) refuse('forbidden', 'Not your post')
    ctx.db.put('availabilities', { ...row, status: 'withdrawn' })
  },

  createCompetition(ctx, input) {
    const { newGroup } = input
    /*
     * Every championship belongs to a group (person-player.md, section 10,
     * decision 5): one of no group the creator had gets a group made for it,
     * published from the start by its address. Rows from before stay as they
     * were: of no group, published, and operated by nobody.
     */
    if (input.groupId !== undefined) {
      if (newGroup !== undefined) refuse('invalid', 'A group, or a new one: not both')
      allow(ctx, input.groupId, 'competition.manage')
    } else {
      if (newGroup === undefined) refuse('invalid', 'A championship belongs to a group')
      if (input.address === undefined) refuse('invalid', 'An open championship needs its address')
      signedIn(ctx)
    }
    const groupId = input.groupId ?? newGroup?.groupId
    if (groupId === undefined) return refuse('invalid', 'A championship belongs to a group')
    const groupName =
      newGroup === undefined ? undefined : (newGroup.name ?? input.name.slice(0, 40).trim())
    if (groupName !== undefined && !GroupName.safeParse(groupName).success) {
      refuse('invalid', 'Name the new group')
    }
    if (input.players !== undefined && input.players.length > 0) {
      /* A new group has its founder alone. */
      const members = new Set(
        newGroup === undefined
          ? membershipsOf(ctx.db)
              .filter((row) => row.groupId === input.groupId)
              .map((row) => row.playerId)
          : [playerIdFor(newGroup.membershipId, newGroup.playerId)],
      )
      if (input.players.some((id) => !members.has(id))) {
        refuse('invalid', 'Not a player of this group')
      }
    }
    const address =
      input.address === undefined ? undefined : checkedSlug(ctx, input.address, input.competitionId)
    if (ctx.db.get('competitions', input.competitionId)) {
      refuse('conflict', 'This competition id is taken')
    }
    refuseIdThatIsAnAddress(ctx, input.competitionId)
    const size = input.playersPerTeam ?? formatTeamSize[input.format]
    if (!CompetitionDates.safeParse(input).success) {
      refuse('invalid', 'It ends after it starts, within two years')
    }
    if (input.places !== undefined && input.places.length > 0 && input.venueId === undefined) {
      refuse('invalid', 'More venues need a main one')
    }
    if (input.venueId !== undefined) found(ctx.db.get('venues', input.venueId), 'Venue')
    checkUses(ctx, input.places ?? [])
    const uses = storedUses({
      main: input.venueId === undefined ? undefined : { venueId: input.venueId },
      uses: input.places ?? [],
    })
    /* A copy of its main venue's clock (C30.5), so its fixtures keep their time if the venue's changes. */
    const timeZone =
      input.timeZone ??
      (input.venueId === undefined ? undefined : ctx.db.get('venues', input.venueId)?.timeZone) ??
      (newGroup === undefined ? groupTimeZone(ctx.db.get('groups', groupId)) : undefined)
    if (newGroup !== undefined && groupName !== undefined) {
      foundGroup(ctx, {
        groupId,
        membershipId: newGroup.membershipId,
        ...(newGroup.playerId === undefined ? {} : { playerId: newGroup.playerId }),
        name: groupName,
        /* Its fees are its organizer's to set, as any group's. */
        dropInFee: Centavos.parse(0),
        monthlyFee: Centavos.parse(0),
        ...(timeZone === undefined ? {} : { timeZone }),
      })
    }
    ctx.db.put('competitions', {
      id: input.competitionId,
      name: input.name,
      groupId,
      ...(address === undefined ? {} : { slug: address }),
      ...(input.venueId === undefined ? {} : { venueId: input.venueId }),
      ...(uses.length === 0 ? {} : { places: uses }),
      ...(input.preset === undefined ? {} : { preset: input.preset }),
      format: input.format,
      status: 'running',
      stages: input.stages,
      teams: input.teams.map((team, order) => ({
        id: team.teamId,
        ...(team.name === undefined ? {} : { name: team.name }),
        ...(team.colours === undefined ? {} : { colours: team.colours }),
        lineup: emptyLineup(size),
        order: Math.min(order, 99),
        cardOrder: [],
      })),
      playersPerTeam: size,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      ...defaultSettings,
      matchMinutes: input.matchMinutes ?? defaultSettings.matchMinutes,
      restMinutes: input.restMinutes ?? defaultSettings.restMinutes,
      /* A group's championship keeps the group's clock unless it says otherwise. */
      timeZone: timeZone ?? defaultSettings.timeZone,
      discipline: input.discipline ?? defaultSettings.discipline,
      players: [...new Set(input.players ?? [])],
    })
  },

  changeCompetitionPlayers(ctx, input) {
    const competition = managedCompetition(ctx, input.competitionId)
    if (competition.status === 'finished') refuse('conflict', 'This competition is over')
    for (const id of input.add) found(ctx.db.get('players', id), 'Player')
    if (competition.groupId !== undefined) {
      const members = new Set(
        membershipsOf(ctx.db)
          .filter((row) => row.groupId === competition.groupId)
          .map((row) => row.playerId),
      )
      if (input.add.some((id) => !members.has(id))) refuse('invalid', 'Not a player of this group')
    }
    const rostered = new Set(competition.teams.flatMap(teamRoster))
    if (input.remove.some((id) => rostered.has(id))) {
      refuse('conflict', 'This player is on a team: they leave it first')
    }
    const removed = new Set(input.remove)
    const players = [...new Set([...competitionPlayers(competition), ...input.add])].filter(
      (id) => !removed.has(id),
    )
    ctx.db.put('competitions', { ...competition, players })
  },

  changeCompetitionTeams(ctx, input) {
    const competition = managedCompetition(ctx, input.competitionId)
    for (const change of input.changes) teamAvatar(ctx, competition.groupId, change)
    if (competition.status === 'finished') refuse('conflict', 'This competition is over')
    const matches = competitionMatches(ctx, competition.id)
    const teams = [...competition.teams]
    const joining: PlayerId[] = []
    for (const change of input.changes) {
      const index = teams.findIndex((team) => team.id === change.teamId)
      if (!sameBoardTeam(teams[index] ?? null, change.before)) {
        refuse('conflict', 'Someone changed this team')
      }
      if (change.after === null) {
        if (
          !mayRemoveTeam(
            competition,
            matches,
            change.teamId,
            (match) => played(ctx, match),
            joinState(ctx, competition),
          )
        ) {
          refuse('conflict', 'This team has games: it withdraws instead')
        }
        teams.splice(index, 1)
        continue
      }
      if (change.after.lineup.slots.length !== competition.playersPerTeam) {
        refuse('invalid', 'A team plays with the size of the competition')
      }
      const before = new Set(change.before ? squadOf(change.before.lineup) : [])
      joining.push(...squadOf(change.after.lineup).filter((id) => !before.has(id)))
      if (index >= 0) teams[index] = change.after
      else if (mayAddTeams(competition, joinState(ctx, competition))) teams.push(change.after)
      else refuse('conflict', 'No team can join this competition now')
    }
    const problem = competitionTeamsProblem(teams, {
      competition,
      before: competition.teams,
      rulings: ctx.db.rows('rulings').filter((row) => row.competitionId === competition.id),
      now: ctx.now,
    })
    if (problem === 'closed') refuse('conflict', 'Registration is closed')
    if (problem !== undefined) refuse('invalid', problem)
    if (competition.groupId !== undefined) {
      const members = new Set(
        membershipsOf(ctx.db)
          .filter((row) => row.groupId === competition.groupId)
          .map((row) => row.playerId),
      )
      if (joining.some((id) => !members.has(id))) refuse('invalid', 'Not a player of this group')
    }
    /* Whoever leaves a team stays signed up, waiting for another one. */
    ctx.db.put('competitions', { ...competition, teams, players: competitionPlayers(competition) })
  },

  scheduleCompetitionMatch(ctx, input) {
    const competition = managedCompetition(ctx, input.competitionId)
    if (!manualStages(competition).some((stage) => stage.id === input.stageId)) {
      refuse('conflict', 'This stage takes no games by hand')
    }
    if (ctx.db.get('matches', input.matchId)) refuse('conflict', 'This match id is taken')
    planFits(ctx, competition, input.plan)
    if (input.plan.scheduledAt !== null) gameDateFits(competition, input.plan.scheduledAt)
    ctx.db.put('matches', {
      id: input.matchId,
      context: {
        kind: 'competition',
        competitionId: competition.id,
        stageId: input.stageId,
        round: input.plan.round,
      },
      homeTeamId: input.plan.homeTeamId,
      awayTeamId: input.plan.awayTeamId,
      status: 'scheduled',
    })
    applyPlan(ctx, found(ctx.db.get('matches', input.matchId), 'Match'), input.plan)
  },

  planMatches(ctx, input) {
    const competition = managedCompetition(ctx, input.competitionId)
    /* Everything is checked before anything is written: all or nothing. */
    const games = input.changes.map(({ matchId, before, after }) => {
      const match = found(ctx.db.get('matches', matchId), 'Match')
      if (match.context.kind !== 'competition' || match.context.competitionId !== competition.id) {
        refuse('invalid', 'Not a game of this competition')
      }
      if (!samePlan(planOf(match), before)) refuse('conflict', 'Someone changed this game')
      const edits = matchEdits(competition, match, played(ctx, match))
      const repaired =
        before.homeTeamId !== after.homeTeamId ||
        before.awayTeamId !== after.awayTeamId ||
        before.round !== after.round
      if (repaired && !edits.has('pairing')) refuse('conflict', 'Who plays this game is decided')
      const moved =
        before.scheduledAt !== after.scheduledAt ||
        before.courtId !== after.courtId ||
        before.postponed !== after.postponed ||
        before.refereeId !== after.refereeId ||
        !samePlan({ ...before, reinforcements: after.reinforcements }, before)
      if (moved && !edits.has('schedule')) refuse('conflict', 'This game was played')
      planFits(ctx, competition, after)
      /* Only a new date is checked: a game kept where it was, or postponed, stays as it is. */
      if (after.scheduledAt !== null && after.scheduledAt !== before.scheduledAt) {
        gameDateFits(competition, after.scheduledAt)
      }
      return { match, after }
    })
    for (const { match, after } of games) applyPlan(ctx, match, after)
  },

  recordWalkover(ctx, input) {
    const { match, base } = eventBase(ctx, input)
    if (match.context.kind !== 'competition') refuse('invalid', 'A W.O. is a competition result')
    const competition = found(
      ctx.db.get('competitions', match.context.competitionId),
      'Competition',
    )
    if (!matchEdits(competition, match, played(ctx, match)).has('walkover')) {
      refuse('conflict', 'This game was played')
    }
    ctx.db.put('matchEvents', { ...base, type: 'walkover', absent: input.absent })
  },

  abandonMatch(ctx, input) {
    const { match, base } = eventBase(ctx, input)
    if (match.context.kind !== 'competition')
      refuse('invalid', 'Only a competition game is abandoned')
    const { context } = match
    const competition = found(ctx.db.get('competitions', context.competitionId), 'Competition')
    if (competition.status === 'finished') refuse('conflict', 'This competition is over')
    const events = ctx.db.rows('matchEvents').filter((event) => event.matchId === match.id)
    const before = abandonmentOf(events)
    if (match.status === 'scheduled' && before !== 'resume') {
      refuse('conflict', 'A game is abandoned once it started')
    }
    if (before === 'replay') {
      /* Once the new game is played, the old one cannot count again. */
      const replayed = competitionMatches(ctx, competition.id).some(
        (other) =>
          other.id !== match.id &&
          other.context.kind === 'competition' &&
          other.context.fixture !== undefined &&
          other.context.fixture === context.fixture &&
          played(ctx, other),
      )
      if (replayed) refuse('conflict', 'The game was already played again')
    }
    ctx.db.put('matchEvents', {
      ...base,
      type: 'abandoned',
      decision: input.decision,
      ...(input.minute === undefined ? {} : { minute: input.minute }),
    })
    if (input.decision === 'resume') {
      /* Back on the schedule, keeping its log: the score continues from where it stopped. */
      const next: Match = { ...match, status: 'scheduled' }
      delete next.startedAt
      delete next.endedAt
      delete next.scheduledAt
      ctx.db.put('matches', next)
    } else if (match.status !== 'finished') {
      ctx.db.put('matches', { ...match, status: 'finished', endedAt: input.at })
    }
  },

  issueRuling(ctx, input) {
    const competition = managedCompetition(ctx, input.competitionId)
    if (ctx.db.get('rulings', input.rulingId)) refuse('conflict', 'This ruling id is taken')
    const { body } = input
    const teams = new Set(competition.teams.map((team) => team.id))
    const standing = standingRulings(
      ctx.db.rows('rulings').filter((row) => row.competitionId === competition.id),
    )
    switch (body.kind) {
      case 'withdrawal':
        if (!teams.has(body.teamId)) refuse('invalid', 'Not a team of this competition')
        if (withdrawalsOf(standing).has(body.teamId)) refuse('conflict', 'This team already left')
        break
      case 'points':
        if (!teams.has(body.teamId)) refuse('invalid', 'Not a team of this competition')
        if (!competition.stages.some((stage) => stage.id === body.stageId && isTableStage(stage))) {
          refuse('invalid', 'Points are taken in a table')
        }
        break
      case 'suspension':
      case 'lateEntry':
        if (!teams.has(body.teamId)) refuse('invalid', 'Not a team of this competition')
        break
      case 'lots':
        if (body.order.some((id) => !teams.has(id)))
          refuse('invalid', 'Not a team of this competition')
        if (new Set(body.order).size !== body.order.length)
          refuse('invalid', 'A team is drawn once')
        if (!competition.stages.some((stage) => stage.id === body.stageId && isTableStage(stage))) {
          refuse('invalid', 'Lots order a table')
        }
        break
      case 'void':
        if (!standing.some((row) => row.id === body.targetId)) {
          refuse('conflict', 'There is no such ruling standing')
        }
        break
    }
    ctx.db.put('rulings', {
      id: input.rulingId,
      competitionId: competition.id,
      at: ctx.now,
      by: actingInCompetition(ctx, competition.id),
      reason: input.reason,
      body,
    })
  },

  changeStages(ctx, input) {
    const competition = managedCompetition(ctx, input.competitionId)
    if (!sameStages(competition.stages, input.before)) {
      refuse('conflict', 'Someone changed the format')
    }
    /* A stage with played games stays: they are facts. */
    const kept = new Set(input.after.map((stage) => stage.id))
    const orphaned = competitionMatches(ctx, competition.id).some(
      (match) =>
        match.context.kind === 'competition' &&
        !kept.has(match.context.stageId) &&
        played(ctx, match),
    )
    if (orphaned) refuse('conflict', 'A stage that has played games cannot be removed')
    /* Nor may a played game stop counting, as a knockout game does when its legs change. */
    const own = competitionMatches(ctx, competition.id)
    const ids = new Set(own.map((match) => match.id))
    const events = new Map<MatchId, MatchEvent[]>()
    for (const event of ctx.db.rows('matchEvents')) {
      if (ids.has(event.matchId))
        events.set(event.matchId, [...(events.get(event.matchId) ?? []), event])
    }
    const rulings = ctx.db.rows('rulings').filter((row) => row.competitionId === competition.id)
    const next = { ...competition, stages: input.after }
    const before = new Set(
      uncountedGames(competition, own, events, championshipOf(competition, own, events, rulings)),
    )
    const after = uncountedGames(next, own, events, championshipOf(next, own, events, rulings))
    if (after.some((id) => !before.has(id))) refuse('conflict', 'A played game would stop counting')
    ctx.db.put('competitions', { ...competition, stages: input.after })
    /* Games of stages that are gone wait aside, so the old format can come back. */
    for (const match of competitionMatches(ctx, competition.id)) {
      if (match.context.kind !== 'competition' || kept.has(match.context.stageId)) continue
      if (match.status === 'discarded') continue
      ctx.db.put('matches', {
        ...match,
        status: 'discarded',
        context: { ...match.context, shelved: true },
      })
    }
  },

  changeCompetitionSettings(ctx, input) {
    const competition = managedCompetition(ctx, input.competitionId)
    const courts = competitionCourts(ctx, competition)
    if (!sameSettings(settingsOf(competition), input.before)) {
      refuse('conflict', 'Someone changed these settings')
    }
    const { after } = input
    const teams = new Set(competition.teams.map((team) => team.id))
    const named = [
      ...after.referees.flatMap((row) => (row.teamId === null ? [] : [row.teamId])),
      ...after.availability.absences.map((row) => row.teamId),
      ...after.availability.hours.map((row) => row.teamId),
    ]
    if (named.some((id) => !teams.has(id))) refuse('invalid', 'Not a team of this competition')
    for (const blackout of after.availability.blackouts) {
      if (blackout.courtId !== null && !courts.has(blackout.courtId)) {
        refuse('invalid', 'Not a court of this venue')
      }
    }
    if (new Set(after.referees.map((row) => row.id)).size !== after.referees.length) {
      refuse('invalid', 'A referee appears once')
    }
    /* A referee taken off keeps no games: their games lose the referee. */
    const kept = new Set(after.referees.map((row) => row.id))
    for (const match of competitionMatches(ctx, competition.id)) {
      if (match.context.kind !== 'competition') continue
      const { refereeId } = match.context
      if (refereeId === undefined || kept.has(refereeId) || played(ctx, match)) continue
      const context = { ...match.context }
      delete context.refereeId
      ctx.db.put('matches', { ...match, context })
    }
    ctx.db.put('competitions', { ...competition, ...after })
  },

  setCompetitionDates(ctx, input) {
    const competition = managedCompetition(ctx, input.competitionId)
    if (!sameDates(datesOf(competition), input.before)) {
      refuse('conflict', 'Someone changed these dates')
    }
    const outside = gamesOutside(competition, input.after, competitionMatches(ctx, competition.id))
    /* Everything is checked before anything is written. */
    for (const match of outside) {
      if (!matchEdits(competition, match, played(ctx, match)).has('schedule')) {
        refuse('conflict', 'A game played or in progress falls outside these dates')
      }
    }
    const agreed = new Set(input.unschedule)
    if (outside.length !== agreed.size || outside.some((match) => !agreed.has(match.id))) {
      refuse('conflict', 'The games outside these dates are not the ones agreed to')
    }
    /* Only the date goes: the court, the referee and the rest of the plan stay for the new one. */
    for (const match of outside) applyPlan(ctx, match, { ...planOf(match), scheduledAt: null })
    ctx.db.put('competitions', { ...competition, ...input.after })
  },

  setCompetitionAddress(ctx, input) {
    const competition = managedCompetition(ctx, input.competitionId)
    const slug = input.slug === null ? null : checkedSlug(ctx, input.slug, competition.id)
    ctx.db.put('competitions', withAddresses(competition, slug))
  },

  updateCompetition(ctx, input) {
    const competition = managedCompetition(ctx, input.competitionId)
    const size = input.playersPerTeam ?? competition.playersPerTeam
    const replays = input.format !== undefined && input.format !== competition.format
    const resizes = size !== competition.playersPerTeam
    if (replays || resizes) {
      const started = competitionPlayStarted(competitionMatches(ctx, competition.id), (match) =>
        ctx.db.rows('matchEvents').filter((event) => event.matchId === match.id),
      )
      if (started) refuse('conflict', 'Its games have begun: the format and the size stay')
    }
    ctx.db.put('competitions', {
      ...competition,
      ...(input.name === undefined ? {} : { name: input.name }),
      ...(input.format === undefined ? {} : { format: input.format }),
      playersPerTeam: size,
      teams: resizes ? competition.teams.map((team) => resizeTeam(team, size)) : competition.teams,
    })
  },

  /* The championship's overview: its description and its awards. */
  setCompetitionDescription(ctx, input) {
    const competition = managedCompetition(ctx, input.competitionId)
    const next: typeof competition = { ...competition }
    if (input.description === null) delete next.description
    else next.description = input.description
    ctx.db.put('competitions', next)
  },

  submitCompetitionBallot(ctx, input) {
    const competition = found(ctx.db.get('competitions', input.competitionId), 'Competition')
    const voter = actingInCompetition(ctx, competition.id)
    const existing = ctx.db
      .rows('competitionPolls')
      .find((poll) => poll.competitionId === competition.id && poll.award === input.award)
    if (existing !== undefined && existing.id !== input.pollId) {
      refuse('conflict', 'This award already has a poll')
    }
    if (existing === undefined && ctx.db.get('competitionPolls', input.pollId)) {
      refuse('conflict', 'This poll id is taken')
    }
    const matches = competitionMatches(ctx, competition.id)
    const ids = new Set(matches.map((match) => match.id))
    const eventsByMatch = new Map<MatchId, MatchEvent[]>()
    for (const event of ctx.db.rows('matchEvents')) {
      if (!ids.has(event.matchId)) continue
      eventsByMatch.set(event.matchId, [...(eventsByMatch.get(event.matchId) ?? []), event])
    }
    /* A championship of no group has no organizers: only who played it votes. */
    const organizer =
      competition.groupId !== undefined &&
      standingOf(ctx, competition.groupId, signedIn(ctx)) === 'admin'
    const refusal = awardBallotRefusal({
      vote: awardVote(competition, ctx.now),
      voting: awardVoting({
        competition,
        matches,
        eventsByMatch,
        positionOf: (playerId) => ctx.db.get('players', playerId)?.position,
      }),
      award: input.award,
      voterId: voter,
      organizer,
      ranking: input.ranking,
    })
    if (refusal !== null) refuseAwardBallot(refusal)
    const poll = existing ?? {
      id: input.pollId,
      competitionId: competition.id,
      award: input.award,
      ballots: [],
    }
    const others = poll.ballots.filter((ballot) => ballot.voterId !== voter)
    ctx.db.put('competitionPolls', {
      ...poll,
      ballots:
        input.ranking.length === 0
          ? others
          : [
              ...others,
              {
                voterId: voter,
                voice: organizer ? ('organizer' as const) : ('player' as const),
                ranking: input.ranking,
                at: ctx.now,
              },
            ],
    })
  },

  closeCompetitionVote(ctx, input) {
    const competition = managedCompetition(ctx, input.competitionId)
    const vote = awardVote(competition, ctx.now)
    if (vote.kind === 'waiting') refuse('conflict', 'The championship has not finished')
    if (vote.kind === 'closed') refuse('conflict', 'This vote is closed')
    ctx.db.put('competitions', { ...competition, voteClosedAt: ctx.now })
  },

  setCompetitionPlaces(ctx, input) {
    const competition = managedCompetition(ctx, input.competitionId)
    const { before, after } = input
    function main(venueId: VenueId | null) {
      return venueId === null ? undefined : { venueId }
    }
    if (
      (competition.venueId ?? null) !== before.main ||
      !sameUses(
        storedUses(competitionPlaces(competition)),
        storedUses({ main: main(before.main), uses: before.uses }),
      )
    ) {
      refuse('conflict', 'Someone changed these places')
    }
    const venue = after.main === null ? undefined : found(ctx.db.get('venues', after.main), 'Venue')
    checkUses(ctx, after.uses)
    const uses = storedUses({ main: main(after.main), uses: after.uses })
    const next: Competition = { ...competition }
    if (after.main === null) delete next.venueId
    else next.venueId = after.main
    /* A new main venue brings its clock (C30.5); with none, the championship keeps the one it has. */
    if (venue !== undefined && after.main !== before.main) next.timeZone = venue.timeZone
    if (uses.length === 0) delete next.places
    else next.places = uses
    ctx.db.put('competitions', next)
  },

  markNoticesSeen(ctx, input) {
    const actor = actingInCompetition(ctx, input.competitionId)
    ctx.db.put('noticesSeen', {
      id: noticesSeenKey(input.competitionId, actor),
      competitionId: input.competitionId,
      playerId: actor,
      seenAt: ctx.now,
    })
  },

  createSeries(ctx, input) {
    if (ctx.db.get('series', input.seriesId)) refuse('conflict', 'This series id is taken')
    const competitions = input.divisions.map((id) => managedCompetition(ctx, id))
    const groups = new Set(competitions.map((row) => row.groupId))
    if (groups.size !== 1) refuse('invalid', 'The divisions of a series belong to one group')
    if (competitions.some((row) => row.series !== undefined)) {
      refuse('conflict', 'A competition is already in a series')
    }
    const [first] = competitions
    ctx.db.put('series', {
      id: input.seriesId,
      name: input.name,
      movement: input.movement,
      ...(first?.groupId === undefined ? {} : { groupId: first.groupId }),
    })
    competitions.forEach((competition, index) => {
      ctx.db.put('competitions', {
        ...competition,
        series: { seriesId: input.seriesId, season: 1, division: index + 1 },
      })
    })
  },

  startSeason(ctx, input) {
    const series = found(ctx.db.get('series', input.seriesId), 'Series')
    const cups = probesOf(ctx).seriesCups(series.id)
    const last = cups.filter(
      (row) => row.series?.seriesId === series.id && row.series.season === input.season - 1,
    )
    if (last.length === 0) refuse('conflict', 'The season before this one does not exist')
    if (
      cups.some((row) => row.series?.seriesId === series.id && row.series.season === input.season)
    ) {
      refuse('conflict', 'This season has started')
    }
    for (const competition of last) managedCompetition(ctx, competition.id)
    const plan = nextSeason(
      series,
      last.map((competition) => ({
        competition,
        view: championshipData(ctx, competition).view,
      })),
    )
    if (!plan) refuse('conflict', 'Every division must finish first')
    if (input.divisions.length !== plan.length) refuse('invalid', 'One competition per division')
    const everyone = new Map<TeamId, CompetitionTeam>(
      last.flatMap((competition) => competition.teams.map((team) => [team.id, team] as const)),
    )
    plan.forEach((division, index) => {
      const target = input.divisions[index]
      const source = last.find((row) => row.id === division.from)
      if (!target || !source) return
      if (ctx.db.get('competitions', target.competitionId)) {
        refuse('conflict', 'This competition id is taken')
      }
      refuseIdThatIsAnAddress(ctx, target.competitionId)
      const next: Competition = {
        ...source,
        id: target.competitionId,
        name: target.name,
        status: 'running',
        teams: division.teamIds.flatMap((teamId, order) => {
          const team = everyone.get(teamId)
          return team ? [{ ...team, order: Math.min(order, 99) }] : []
        }),
        series: { seriesId: series.id, season: input.season, division: division.division },
        /* A new season runs as long as the last one did, from today. */
        ...seasonDates(ctx, source),
        /* Only who was waiting carries over: a team's players move with their team. */
        players: competitionPlayers(source).filter(
          (id) => !source.teams.some((team) => teamRoster(team).includes(id)),
        ),
      }
      /* An address names one championship: the new season starts without one. */
      delete next.slug
      delete next.formerSlugs
      ctx.db.put('competitions', next)
      settleCompetition(ctx, next.id)
    })
  },

  /* Deleting: tombstones the reads skip (deletions.ts). */
  deleteSession(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    const actor = allow(ctx, session.groupId, 'session.manage')
    refuseStandingMoney(ctx, session.groupId, { sessionId: session.id })
    releaseCourts(ctx, actor, forSession(session.id))
    ctx.db.markDeleted({ kind: 'session', id: session.id, by: actor, at: ctx.now })
  },

  restoreSession(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    if (!ctx.db.deletion('session', session.id)) return
    allow(ctx, session.groupId, 'session.manage')
    if (ctx.db.deletion('group', session.groupId)) refuse('notFound', 'Group not found')
    if (ctx.db.deletion('venue', session.venueId)) refuse('conflict', 'Its venue was deleted')
    ctx.db.unmarkDeleted('session', session.id)
  },

  deleteCompetition(ctx, input) {
    const competition = managedCompetition(ctx, input.competitionId)
    const actor = actingInCompetition(ctx, competition.id)
    if (competition.series !== undefined) {
      refuse('conflict', 'A division of a series is not deleted')
    }
    const groupId = competition.groupId
    if (groupId !== undefined) {
      refuseStandingMoney(ctx, groupId, { competitionId: competition.id })
    }
    releaseCourts(ctx, personActing(ctx), { competitions: [competition.id] })
    ctx.db.markDeleted({ kind: 'competition', id: competition.id, by: actor, at: ctx.now })
  },

  restoreCompetition(ctx, input) {
    const competition = found(ctx.db.get('competitions', input.competitionId), 'Competition')
    if (!ctx.db.deletion('competition', competition.id)) return
    managedCompetition(ctx, competition.id)
    if (competition.groupId !== undefined && ctx.db.deletion('group', competition.groupId)) {
      refuse('notFound', 'Group not found')
    }
    ctx.db.unmarkDeleted('competition', competition.id)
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
    releaseCourts(ctx, actor, {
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

  deleteVenue(ctx, input) {
    const actor = personActing(ctx)
    const venue = found(ctx.db.get('venues', input.venueId), 'Venue')
    if (!mayDeleteVenue(ctx, venue, actor)) refuse('forbidden', 'Not allowed to delete this venue')
    if (venueInUse(ctx, venue.id)) refuse('conflict', 'This venue is in use')
    ctx.db.markDeleted({ kind: 'venue', id: venue.id, by: actor, at: ctx.now })
  },

  restoreVenue(ctx, input) {
    const actor = personActing(ctx)
    const venue = found(ctx.db.get('venues', input.venueId), 'Venue')
    if (!ctx.db.deletion('venue', venue.id)) return
    if (!mayDeleteVenue(ctx, venue, actor)) refuse('forbidden', 'Not allowed to restore this venue')
    ctx.db.unmarkDeleted('venue', venue.id)
  },

  revokeInvite(ctx, input) {
    const invite = found(ctx.db.get('invites', input.inviteId), 'Invite')
    allow(ctx, invite.groupId, 'session.manage')
    if (invite.expiresAt <= ctx.now) return
    ctx.db.put('invites', { ...invite, expiresAt: ctx.now })
  },

  setSessionCourtCost(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    if (session.status === 'cancelled') refuse('conflict', 'A cancelled session cannot change')
    const split = effectiveEntries(groupLedger(ctx, session.groupId)).some(
      (entry) =>
        entry.kind === 'expense' && entry.category === 'court' && entry.sessionId === session.id,
    )
    if (split) refuse('conflict', 'The court was already split for this session')
    ctx.db.put('sessions', { ...session, courtCost: input.courtCost })
  },
  inviteToGroup(ctx, input) {
    const actor = allow(ctx, input.groupId, 'roster.edit')
    const offered =
      input.linkPlayerId === undefined
        ? undefined
        : found(ctx.db.get('players', input.linkPlayerId), 'Player')
    if (offered !== undefined) {
      if (offered.groupId !== input.groupId) refuse('notFound', 'Player is not in this group')
      if (taken(offered)) refuse('conflict', 'Someone is linked to this player')
    }
    /* Offering a Player to someone already in the group is how the person confirms a join (section 3.9). */
    const player = reachedPerson(ctx, input, offered !== undefined)
    if (joinWayOf(player) !== 'invitation') refuse('invalid', 'Nobody to ask: add them')
    if (ctx.db.get('groupInvitations', input.invitationId)) {
      refuse('conflict', 'This invitation id is taken')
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
    if (block === 'pending') refuse('conflict', 'Already invited')
    if (block === 'declined') refuse('conflict', 'They said no not long ago')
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
    if (invitation.status !== 'pending') refuse('conflict', 'This invitation is closed')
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
    if (invitation.status !== 'pending') refuse('conflict', 'This invitation is closed')
    ctx.db.put('groupInvitations', { ...invitation, status: 'withdrawn', closedAt: ctx.now })
  },

  recordPeriod(ctx, input) {
    const { match, base } = eventBase(ctx, input)
    startedOnly(match)
    if (extraTimeOf(matchLog(ctx, match.id)) !== undefined) {
      refuse('conflict', 'Extra time already began')
    }
    ctx.db.put('matchEvents', {
      ...base,
      type: 'period',
      period: 'extraTime',
      ...(input.goldenGoal === undefined ? {} : { goldenGoal: input.goldenGoal }),
      ...(input.untracked === undefined ? {} : { untracked: input.untracked }),
    })
  },

  recordClock(ctx, input) {
    const { match, base } = eventBase(ctx, input)
    if (match.status !== 'live') refuse('conflict', 'Only a match being played has a running clock')
    ctx.db.put('matchEvents', { ...base, type: 'clock', running: input.running })
  },

  recordShootout(ctx, input) {
    const { match, base } = eventBase(ctx, input)
    startedOnly(match)
    checkShootout(ctx, match, input, new Set([base.id]))
    putShootout(ctx, base, input)
  },

  recordKick(ctx, input) {
    const { match, base } = eventBase(ctx, input)
    startedOnly(match)
    inMatch(match, input.teamId)
    const shootout = deciderOf(match, matchLog(ctx, match.id))
    /* Only the match's standing shoot-out, played kick by kick, takes a kick. */
    if (
      shootout?.kind !== 'shootout' ||
      shootout.eventId !== input.shootoutId ||
      shootout.state === undefined
    ) {
      refuse('conflict', 'Not the shoot-out being played')
    }
    if (shootout.winner !== undefined) refuse('conflict', 'This shoot-out is decided')
    if (shootout.kicks.some((kick) => kick.order === input.order)) {
      refuse('conflict', 'This kick was already taken')
    }
    ctx.db.put('matchEvents', {
      ...base,
      type: 'kick',
      shootoutId: input.shootoutId,
      teamId: input.teamId,
      order: input.order,
      outcome: input.outcome,
      ...(input.takerId === undefined ? {} : { takerId: input.takerId }),
      ...(input.keeperId === undefined ? {} : { keeperId: input.keeperId }),
    })
  },

  amendKick(ctx, input) {
    const { match, base } = eventBase(ctx, input)
    const { content } = input
    inMatch(match, content.teamId)
    const original = found(ctx.db.get('matchEvents', input.targetId), 'Event')
    if (
      original.matchId !== match.id ||
      original.type !== 'kick' ||
      original.status !== 'official'
    ) {
      refuse('conflict', 'Only a kick of this match can be amended')
    }
    if (ctx.db.get('matchEvents', input.replacementId)) refuse('conflict', 'This event id is taken')
    const replaced = matchLog(ctx, match.id).some(
      (event) => event.type === 'void' && event.targetId === original.id,
    )
    /* Two edits of one kick must not become two kicks. */
    if (replaced) refuse('conflict', 'This kick was already changed')
    /* Append-only: void the kick and append its new version, with its shoot-out and order. */
    ctx.db.put('matchEvents', { ...base, type: 'void', targetId: original.id })
    ctx.db.put('matchEvents', {
      ...base,
      id: input.replacementId,
      at: original.at,
      seq: original.seq,
      type: 'kick',
      shootoutId: original.shootoutId,
      order: original.order,
      teamId: content.teamId,
      outcome: content.outcome,
      ...(content.takerId === undefined ? {} : { takerId: content.takerId }),
      ...(content.keeperId === undefined ? {} : { keeperId: content.keeperId }),
    })
  },
}

/* --------------------------------- Deleting --------------------------------- */

/** Money is never deleted with what it was for: it is reversed in the caixa first. */
function refuseStandingMoney(
  ctx: Context,
  groupId: GroupId,
  target: { sessionId: SessionId } | { competitionId: CompetitionId },
): void {
  if (standingEntriesFor(groupLedger(ctx, groupId), target).length > 0) {
    refuse('conflict', 'Its caixa entries still count: reverse them first')
  }
}

/** Courts held for what will not happen are given back. */
function releaseCourts(ctx: Context, actor: PlayerId, target: BookingTarget): void {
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

function forSession(sessionId: SessionId): BookingTarget {
  return { sessions: [sessionId] }
}

/** Who added the venue, or who may edit it now. */
function mayDeleteVenue(ctx: Context, venue: Venue, actor: PlayerId): boolean {
  const added = ctx.db
    .rows('venueChanges')
    .some(
      (change) => change.venueId === venue.id && change.kind === 'created' && change.by === actor,
    )
  if (added) return true
  const reach = reachOf(ctx, actor)
  return mayEditVenue(venue, actor, reach.adminOf, reach.managerOf)
}

/** Whether anything still in sight points at the venue (`venue-use.ts`, the `venueAgenda` query's rule too). */
function venueInUse(ctx: Context, venueId: VenueId): boolean {
  return probesOf(ctx).venueInUse(venueId)
}

/** Whether a game has happened: finished, live, or decided by W.O. */
function played(ctx: Context, match: Match): boolean {
  return isPlayed(
    match,
    ctx.db.rows('matchEvents').filter((event) => event.matchId === match.id),
  )
}

/** Write a game's plan onto it: only the plan changes, never what happened in it. */
function applyPlan(ctx: Context, match: Match, plan: MatchPlan): void {
  if (match.context.kind !== 'competition') return
  const context = { ...match.context, round: plan.round }
  if (plan.courtId === null) delete context.courtId
  else context.courtId = plan.courtId
  if (plan.postponed === null) delete context.postponed
  else context.postponed = plan.postponed
  if (plan.refereeId === null) delete context.refereeId
  else context.refereeId = plan.refereeId
  const asked = plan.reinforcements
  if (asked === undefined || asked.home.length + asked.away.length === 0) {
    delete context.reinforcements
  } else context.reinforcements = asked
  const next: Match = {
    ...match,
    homeTeamId: plan.homeTeamId,
    awayTeamId: plan.awayTeamId,
    context,
  }
  if (plan.scheduledAt === null) delete next.scheduledAt
  else next.scheduledAt = plan.scheduledAt
  ctx.db.put('matches', next)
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
function checkedSlug<Slug extends string>(ctx: Context, slug: Slug, owner: string): Slug {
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
      return refuse('conflict', 'This address is taken')
  }
}

/** A new championship or pelada cannot take an id that is someone's address: the id would win. */
function refuseIdThatIsAnAddress(ctx: Context, id: string): void {
  const lower = id.toLowerCase()
  const users = probesOf(ctx).addressUsers(lower)
  const rows = [...users.competitions, ...users.sessions]
  const named = rows.some((row) => row.slug === lower || row.formerSlugs?.includes(lower) === true)
  if (named) refuse('conflict', 'This id is an address in use')
}

/** The row after it chooses `slug`: the address it leaves joins its former ones (`readdressed`). */
function withAddresses<Row extends Competition | Session>(row: Row, slug: string | null): Row {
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
function foundGroup(
  ctx: Context,
  input: Omit<CommandData<'createGroup'>, 'slots'> & {
    slots?: CommandData<'createGroup'>['slots']
    timeZone?: string
  },
): void {
  const { membershipId, playerId, groupId, icon, colour, timeZone, ...group } = input
  if (ctx.db.get('groups', groupId)) refuse('conflict', 'This group id is taken')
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

/** A competition this person organizes. */

function managedCompetition(ctx: Context, competitionId: CompetitionId): Competition {
  const competition = found(ctx.db.get('competitions', competitionId), 'Competition')
  if (competition.groupId === undefined) refuse('forbidden', 'This competition has no organizer')
  allow(ctx, competition.groupId, 'competition.manage')
  return competition
}

function competitionMatches(ctx: Context, competitionId: CompetitionId): Match[] {
  return ctx.db
    .rows('matches')
    .filter(
      (match) =>
        match.context.kind === 'competition' && match.context.competitionId === competitionId,
    )
}

/** Refuse a plan whose teams or court are not the competition's. */
function planFits(ctx: Context, competition: Competition, plan: MatchPlan): void {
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

/** The dates of a new season: as long as the one it follows and at its hours, from today. */
function seasonDates(ctx: Context, source: Competition): CompetitionDates {
  return datesFrom(
    datesOf(source),
    LocalDate.parse(calendarDay(Date.parse(ctx.now), source.timeZone)),
  )
}

/** Refuse a game planned to kick off before the championship starts or after it ends. */
function gameDateFits(competition: Competition, at: Instant): void {
  const problem = gameDateProblem(competition, at)
  if (problem === 'beforeStart') refuse('invalid', 'This time is before the championship starts')
  if (problem === 'afterEnd') refuse('invalid', 'This time is after the championship ends')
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
function mayPlayFor(ctx: Context, competition: Competition, playerIds: readonly PlayerId[]): void {
  const known = new Set<PlayerId>(competitionPlayers(competition))
  if (competition.groupId !== undefined) {
    for (const row of membershipsOf(ctx.db)) {
      if (row.groupId === competition.groupId) known.add(row.playerId)
    }
  }
  if (playerIds.some((id) => !known.has(id))) refuse('invalid', 'Not a player of this competition')
}

/**
 * A championship game credits only its own people: whoever scores, passes, is
 * booked or is named in a moment is on one of its two sides, as they started
 * or after substitutions. A side the game has not recorded answers with its
 * team's roster. `kept` are names an amended line already had: an edit never
 * loses them. A line naming nobody is always fine.
 */
function namedInGame(
  ctx: Context,
  match: Match,
  named: readonly (PlayerId | undefined)[],
  kept: readonly (PlayerId | undefined)[] = [],
): void {
  const { context } = match
  if (context.kind !== 'competition') return
  const ids = named.filter((id) => id !== undefined).filter((id) => !kept.includes(id))
  if (ids.length === 0) return
  const events = matchLog(ctx, match.id)
  const competition = ctx.db.get('competitions', context.competitionId)
  const people = new Set(
    (['home', 'away'] as const).flatMap((side) => {
      const start = sideStart(match, events, side)
      const now = sideNow(match, events, side)
      if (start !== undefined && now !== undefined) {
        return [...squadOf(start.lineup), ...squadOf(now.lineup)]
      }
      const id = side === 'home' ? match.homeTeamId : match.awayTeamId
      const team = competition?.teams.find((row) => row.id === id)
      return team === undefined ? [] : teamRoster(team)
    }),
  )
  if (ids.some((id) => !people.has(id))) {
    refuse('invalid', 'Only the people of the two teams of this game can be named')
  }
}

/** The people a line of play names, of any kind. */
function namedBy(line: CommandData<'amendEvent'>['content']): (PlayerId | undefined)[] {
  return [
    'scorerId' in line ? line.scorerId : undefined,
    'assistId' in line ? line.assistId : undefined,
    'playerId' in line ? line.playerId : undefined,
    ...('players' in line ? line.players : []),
  ]
}

/** Every court the games may use, across the competition's places. */
function competitionCourts(ctx: Context, competition: Competition): Set<CourtId> {
  return new Set(
    placeList(competitionPlaces(competition)).flatMap((use) => {
      const venue = ctx.db.get('venues', use.venueId)
      if (venue === undefined) return []
      return use.courtIds.length > 0 ? use.courtIds : venue.courts.map((court) => court.id)
    }),
  )
}

/**
 * Both teams as they are when the game starts, with the reforcos asked for
 * it: what it will always say about who played.
 */
function sidesOf(competition: Competition, match: Match) {
  function side(teamId: TeamId, which: Side) {
    const team = found(
      competition.teams.find((row) => row.id === teamId),
      'Team',
    )
    /* A roster changed since the ask may now hold them on the other side: they stay there. */
    const otherId = which === 'home' ? match.awayTeamId : match.homeTeamId
    const rival = competition.teams.find((row) => row.id === otherId)
    const other = new Set(rival === undefined ? [] : teamRoster(rival))
    const asked = askedReinforcements(match, which).filter((id) => !other.has(id))
    return sideOf(sideAtKickOff(team, asked), competitionTeamOrdinal(competition, team.id))
  }
  return { home: side(match.homeTeamId, 'home'), away: side(match.awayTeamId, 'away') }
}

/* ---------------------------------- History --------------------------------- */

type Before = {
  competitions: Map<CompetitionId, Competition>
  matches: Map<MatchId, Match>
}

function teamsOfMatch(ctx: Context, matchId: MatchId): TeamId[] {
  const match = ctx.db.get('matches', matchId)
  return match ? [match.homeTeamId, match.awayTeamId] : []
}

function planParts(before: MatchPlan, after: MatchPlan): PlanPart[] {
  const parts: PlanPart[] = []
  if (before.scheduledAt !== after.scheduledAt) parts.push('time')
  if (before.courtId !== after.courtId) parts.push('court')
  if (before.homeTeamId !== after.homeTeamId || before.awayTeamId !== after.awayTeamId) {
    parts.push('pairing')
  }
  if (before.round !== after.round) parts.push('round')
  if (before.postponed !== after.postponed) parts.push('postponed')
  if (before.refereeId !== after.refereeId) parts.push('referee')
  if (!samePlan({ ...before, reinforcements: after.reinforcements }, before)) {
    parts.push('reinforcements')
  }
  return parts
}

function settingsParts(before: CompetitionSettings, after: CompetitionSettings): SettingsPart[] {
  const parts: SettingsPart[] = []
  function differs(key: keyof CompetitionSettings): boolean {
    return JSON.stringify(before[key]) !== JSON.stringify(after[key])
  }
  if (differs('matchMinutes') || differs('restMinutes')) parts.push('timing')
  if (differs('timeZone')) parts.push('timeZone')
  if (differs('discipline')) parts.push('discipline')
  if (differs('registration')) parts.push('registration')
  if (differs('availability')) parts.push('availability')
  if (differs('referees')) parts.push('referees')
  return parts
}

function stageDiff(before: readonly Stage[], after: readonly Stage[]) {
  const was = new Map(before.map((stage) => [stage.id, JSON.stringify(stage)]))
  const now = new Map(after.map((stage) => [stage.id, JSON.stringify(stage)]))
  return {
    added: after.filter((stage) => !was.has(stage.id)).map((stage) => stage.id),
    removed: before.filter((stage) => !now.has(stage.id)).map((stage) => stage.id),
    edited: after
      .filter((stage) => was.has(stage.id) && was.get(stage.id) !== now.get(stage.id))
      .map((stage) => stage.id),
  }
}

function teamDiff(before: readonly CompetitionTeam[], after: readonly CompetitionTeam[]) {
  const was = new Map(before.map((team) => [team.id, team]))
  const now = new Set(after.map((team) => team.id))
  return {
    added: after.filter((team) => !was.has(team.id)).map((team) => team.id),
    removed: before.filter((team) => !now.has(team.id)).map((team) => team.id),
    edited: after
      .filter((team) => {
        const old = was.get(team.id)
        return old !== undefined && !sameBoardTeam(old, team)
      })
      .map((team) => team.id),
  }
}

type Written = { competitionId: CompetitionId; body: LogBody; teams: TeamId[] }

/** The commands that leave a line in a championship's history. */
const historied = [
  'createCompetition',
  'changeCompetitionTeams',
  'changeCompetitionPlayers',
  'scheduleCompetitionMatch',
  'planMatches',
  'recordWalkover',
  'abandonMatch',
  'finishMatch',
  'recordDecider',
  'voidEvent',
  'discardMatch',
  'resetGame',
  'restoreMatch',
  'issueRuling',
  'changeStages',
  'changeCompetitionSettings',
  'setCompetitionDates',
  'startSeason',
  /* Through a call, a team or a player joins a championship. */
  'decideApplication',
  'answerInvitation',
  /* A shoot-out leaves a result line once it is decided. */
  'recordShootout',
  'recordKick',
  'amendKick',
] as const satisfies readonly CommandName[]
type Historied = (typeof historied)[number]

function isHistoried(name: CommandName): name is Historied {
  return historied.some((entry) => entry === name)
}

/** The history a command leaves, read from its input and from what it changed. */
function historyOf(name: Historied, ctx: Context, data: unknown, before: Before): Written[] {
  function matchEntry(matchId: MatchId, body: LogBody): Written[] {
    const match = ctx.db.get('matches', matchId)
    if (match?.context.kind !== 'competition') return []
    return [{ competitionId: match.context.competitionId, body, teams: teamsOfMatch(ctx, matchId) }]
  }
  /** The teams a command added, removed or changed, as one line; none if nothing moved. */
  function teamsEntry(competitionId: CompetitionId): Written[] {
    const after = ctx.db.get('competitions', competitionId)
    const old = before.competitions.get(competitionId)
    if (!after || !old) return []
    const diff = teamDiff(old.teams, after.teams)
    const teams = [...diff.added, ...diff.removed, ...diff.edited]
    return teams.length === 0 ? [] : [{ competitionId, body: { kind: 'teams', ...diff }, teams }]
  }
  const input = commands[name].input.parse(data)
  switch (name) {
    case 'createCompetition': {
      const { competitionId } = commands.createCompetition.input.parse(input)
      return [{ competitionId, body: { kind: 'created' }, teams: [] }]
    }
    case 'changeCompetitionTeams': {
      const { competitionId } = commands.changeCompetitionTeams.input.parse(input)
      return teamsEntry(competitionId)
    }
    case 'changeCompetitionPlayers': {
      const { competitionId } = commands.changeCompetitionPlayers.input.parse(input)
      const after = ctx.db.get('competitions', competitionId)
      const old = before.competitions.get(competitionId)
      if (!after || !old) return []
      const was = new Set(competitionPlayers(old))
      const now = new Set(competitionPlayers(after))
      const added = [...now].filter((id) => !was.has(id))
      const removed = [...was].filter((id) => !now.has(id))
      return added.length + removed.length === 0
        ? []
        : [{ competitionId, body: { kind: 'players', added, removed }, teams: [] }]
    }
    case 'decideApplication':
    case 'answerInvitation': {
      /* A session call, or a refusal, changes no championship and leaves no line. */
      const { callId } = z.object({ callId: OpenCallId }).parse(input)
      const call = ctx.db.get('openCalls', callId)
      return call === undefined || call.kind === 'session' ? [] : teamsEntry(call.competitionId)
    }
    case 'scheduleCompetitionMatch': {
      const { matchId } = commands.scheduleCompetitionMatch.input.parse(input)
      return matchEntry(matchId, { kind: 'gameAdded', matchId })
    }
    case 'planMatches': {
      const { competitionId, changes } = commands.planMatches.input.parse(input)
      const parts = changes.flatMap((change) => {
        const touched = planParts(change.before, change.after)
        return touched.length === 0 ? [] : [{ matchId: change.matchId, parts: touched }]
      })
      if (parts.length === 0) return []
      const teams = changes.flatMap((change) => [
        change.before.homeTeamId,
        change.before.awayTeamId,
        change.after.homeTeamId,
        change.after.awayTeamId,
      ])
      return [
        { competitionId, body: { kind: 'planned', changes: parts }, teams: [...new Set(teams)] },
      ]
    }
    case 'recordWalkover': {
      const { matchId, absent } = commands.recordWalkover.input.parse(input)
      return matchEntry(matchId, { kind: 'walkover', matchId, absent })
    }
    case 'abandonMatch': {
      const { matchId, decision } = commands.abandonMatch.input.parse(input)
      return matchEntry(matchId, { kind: 'abandoned', matchId, decision })
    }
    case 'finishMatch': {
      /* Sent again once over, it changes nothing and says nothing new. */
      const { matchId } = commands.finishMatch.input.parse(input)
      if (before.matches.get(matchId)?.status === 'finished') return []
      return matchEntry(matchId, { kind: 'result', matchId })
    }
    case 'recordDecider': {
      const { matchId } = commands.recordDecider.input.pick({ matchId: true }).parse(input)
      return matchEntry(matchId, { kind: 'result', matchId })
    }
    case 'recordShootout':
    case 'recordKick':
    case 'amendKick': {
      /* Only once the shoot-out is decided: a kick that decides nothing leaves no line. */
      const { matchId } = z.object({ matchId: MatchId }).parse(input)
      const match = ctx.db.get('matches', matchId)
      if (!match) return []
      const decider = deciderOf(match, matchLog(ctx, matchId))
      return decider?.kind === 'shootout' && decider.winner !== undefined
        ? matchEntry(matchId, { kind: 'result', matchId })
        : []
    }
    case 'voidEvent': {
      const { matchId } = commands.voidEvent.input.parse(input)
      return matchEntry(matchId, { kind: 'voided', matchId })
    }
    case 'resetGame': {
      /* Every line taken back at once: one "voided" line in the history. */
      const { matchId } = commands.resetGame.input.parse(input)
      return matchEntry(matchId, { kind: 'voided', matchId })
    }
    case 'discardMatch': {
      const { matchId } = commands.discardMatch.input.parse(input)
      return matchEntry(matchId, { kind: 'discarded', matchId })
    }
    case 'restoreMatch': {
      const { matchId } = commands.restoreMatch.input.parse(input)
      return matchEntry(matchId, { kind: 'restored', matchId })
    }
    case 'issueRuling': {
      const { competitionId, rulingId, body } = commands.issueRuling.input.parse(input)
      const teams = body.kind === 'lots' ? body.order : body.kind === 'void' ? [] : [body.teamId]
      return [{ competitionId, body: { kind: 'ruling', rulingId, body }, teams }]
    }
    case 'changeStages': {
      const { competitionId, before: old, after } = commands.changeStages.input.parse(input)
      return [{ competitionId, body: { kind: 'stages', ...stageDiff(old, after) }, teams: [] }]
    }
    case 'changeCompetitionSettings': {
      const parsed = commands.changeCompetitionSettings.input.parse(input)
      const parts = settingsParts(parsed.before, parsed.after)
      if (parts.length === 0) return []
      return [{ competitionId: parsed.competitionId, body: { kind: 'settings', parts }, teams: [] }]
    }
    case 'setCompetitionDates': {
      /* Only the games it took the date from: the dates themselves are not history. */
      const { competitionId, unschedule } = commands.setCompetitionDates.input.parse(input)
      if (unschedule.length === 0) return []
      const changes = unschedule.map((matchId) => ({ matchId, parts: ['time' as const] }))
      const teams = unschedule.flatMap((matchId) => teamsOfMatch(ctx, matchId))
      /* A line holds 200 games, as one `planMatches` does. */
      return Array.from({ length: Math.ceil(changes.length / 200) }, (_, index) => ({
        competitionId,
        body: { kind: 'planned' as const, changes: changes.slice(index * 200, index * 200 + 200) },
        teams: [...new Set(teams)],
      }))
    }
    case 'startSeason': {
      const { seriesId, season, divisions } = commands.startSeason.input.parse(input)
      return divisions.map(({ competitionId }) => ({
        competitionId,
        body: { kind: 'season', seriesId, season },
        teams: [],
      }))
    }
  }
}

function writeHistory(name: CommandName, ctx: Context, data: unknown, before: Before): boolean {
  if (!isHistoried(name)) return false
  const entries = historyOf(name, ctx, data, before)
  for (const entry of entries) {
    ctx.db.put('competitionLog', {
      id: LogEntryId.parse(ctx.newId()),
      competitionId: entry.competitionId,
      at: ctx.now,
      by: actingInCompetition(ctx, entry.competitionId),
      body: entry.body,
      teams: entry.teams,
    })
  }
  return entries.length > 0
}

/* --------------------------------- Transport -------------------------------- */

export type ApiResponse =
  | { status: 200; body: { rows: unknown[] } }
  | { status: 204 }
  | { status: 400 | 401 | 403 | 404 | 409 | 429; body: ApiError }

/** An answer of the subject reads: its body, or a refusal. */
export type BodyResponse<Body> =
  { status: 200; body: Body } | { status: 400 | 401 | 403 | 404 | 409 | 429; body: ApiError }

function refused<Body>(code: ApiErrorCode, message: string): BodyResponse<Body> {
  return { status: statusOf[code], body: { error: { code, message } } }
}

const statusOf: Record<ApiErrorCode, 400 | 401 | 403 | 404 | 409 | 429> = {
  invalid: 400,
  unauthenticated: 401,
  forbidden: 403,
  notFound: 404,
  conflict: 409,
  simulated: 403,
  unavailable: 403,
  // Only the real API counts requests (`apps/api/src/limit.ts`).
  limited: 429,
}

function refusal(code: ApiErrorCode, message: string): ApiResponse {
  return { status: statusOf[code], body: { error: { code, message } } }
}

/** Why someone may not upload a file for this owner, if they may not. */
function mayUpload(db: Db, owner: MediaFileOwner, actor: Actor): ApiResponse | undefined {
  if (owner.kind === 'group') {
    if (!db.get('groups', owner.groupId)) return refusal('notFound', 'Group not found')
    return can(standingIn(db, owner.groupId, actor), 'media.add')
      ? undefined
      : refusal('forbidden', 'Not allowed: media.add')
  }
  const venue = db.get('venues', owner.venueId)
  if (!venue) return refusal('notFound', 'Venue not found')
  const mine = playersOf(db, actor)
  const adminOf = membershipsOf(db)
    .filter((row) => mine.has(row.playerId) && row.role === 'admin')
    .flatMap((row) => db.get('groups', row.groupId) ?? [])
  const person = namedOutside(actor)
  const managerOf = db.rows('clubs').filter((club) => club.managers.includes(person))
  return mayEditVenue(venue, person, adminOf, managerOf)
    ? undefined
    : refusal('forbidden', 'Not allowed: venue.edit')
}

function isCommand(name: string): name is CommandName {
  return name in commands
}

/** The commands that take a tombstone away, which name what is out of sight on purpose. */
const restores: ReadonlySet<CommandName> = new Set([
  'restoreSession',
  'restoreCompetition',
  'restoreGroup',
  'restoreVenue',
])

/**
 * The command's context with its store watched against what it declares it
 * reads (`commandScopes`), when the backend was asked to watch. The cast is
 * sound for the same reason as `run`'s: `name` selected the schema that
 * produced `data`.
 */
function watched(name: CommandName, ctx: Context, data: unknown): Context {
  if (ctx.guard === undefined) return ctx
  const selves = new Set<string>(ctx.actor === undefined ? [] : playersOf(ctx.db, ctx.actor))
  if (ctx.actor !== undefined) selves.add(ctx.actor)
  const ask = scopeOf(name, data as never)
  const guarded = guardStore(ctx.db, name, ask, data, selves, ctx.guard)
  /* The probes read the store unwatched, and what they return is read by key. */
  const probes = admittedProbes(ctx.probes ?? memoryProbes(ctx.db), guarded.admit)
  /* A fact is an answer, never rows: nothing is admitted, the ask is told. */
  const facts = declaredFacts(ctx.facts ?? memoryFacts(ctx.db), guarded.asked)
  return { ...ctx, db: guarded.store, probes, facts }
}

/** The resource each kind of tombstone marks. */
const tombstoned: Record<DeletionKind, ResourceName> = {
  session: 'sessions',
  competition: 'competitions',
  group: 'groups',
  venue: 'venues',
  teamDraft: 'teamDrafts',
}

/** `db`, noting each resource whose rows a command puts, removes or marks deleted. */
function notingWrites(db: Db, written: Set<ResourceName>): Db {
  return new Proxy(db, {
    get(target, property, receiver) {
      if (property === 'put') {
        return (name: ResourceName, row: Row<ResourceName>) => {
          written.add(name)
          target.put(name, row)
        }
      }
      if (property === 'remove') {
        return (name: ResourceName, key: string) => {
          written.add(name)
          target.remove(name, key)
        }
      }
      if (property === 'markDeleted') {
        return (deletion: Parameters<Db['markDeleted']>[0]) => {
          written.add(tombstoned[deletion.kind])
          target.markDeleted(deletion)
        }
      }
      if (property === 'unmarkDeleted') {
        return (kind: DeletionKind, id: string) => {
          written.add(tombstoned[kind])
          target.unmarkDeleted(kind, id)
        }
      }
      return Reflect.get(target, property, receiver) as unknown
    },
  })
}

/**
 * `db`, telling `touched` the group of each Player row written or removed,
 * and each group written that was not there before.
 */
function notingPlayers(db: Db, touched: { players: Set<string>; created: Set<string> }): Db {
  function note(row: { groupId?: string | undefined } | undefined): void {
    if (row?.groupId !== undefined) touched.players.add(row.groupId)
  }
  return new Proxy(db, {
    get(target, property, receiver) {
      if (property === 'put') {
        return (name: ResourceName, row: Row<ResourceName>) => {
          if (name === 'players') note(row as Row<'players'>)
          if (name === 'groups') {
            const { id } = row as Row<'groups'>
            if (target.get('groups', id) === undefined) touched.created.add(id)
          }
          target.put(name, row)
        }
      }
      if (property === 'remove') {
        return (name: ResourceName, key: string) => {
          if (name === 'players') note(target.get('players', key))
          target.remove(name, key)
        }
      }
      return Reflect.get(target, property, receiver) as unknown
    },
  })
}

function matchAsked(ctx: Context, data: unknown): [MatchId, Match][] {
  const asked = z.object({ matchId: MatchId }).safeParse(data)
  if (!asked.success) return []
  const row = ctx.db.get('matches', asked.data.matchId)
  return row ? [[asked.data.matchId, row]] : []
}

/**
 * Run one validated command, then bring every championship it touched up to
 * date. Returns the resources it wrote. The handler cast is sound: `name`
 * selected the schema that produced `data`, and it selects the matching
 * handler here.
 */
function run(name: CommandName, given: Context, data: unknown): ResourceName[] {
  const written = new Set<ResourceName>()
  const watching = watched(name, given, data)
  const ctx = { ...watching, db: notingWrites(watching.db, written) }
  const competitions = competitionsTouched(ctx, data)
  const before: Before = {
    competitions: new Map(
      competitions.flatMap((id) => {
        const row = ctx.db.get('competitions', id)
        return row ? [[id, row] as const] : []
      }),
    ),
    /* The match a command names, as it was: whether it changed decides its history line. */
    matches: new Map(matchAsked(ctx, data)),
  }
  const handler = handlers[name] as (ctx: Context, input: unknown) => void
  const touched = { players: new Set<string>(), created: new Set<string>() }
  handler({ ...ctx, db: notingPlayers(ctx.db, touched), command: name }, data)
  /*
   * Every role starts or ends on a Player row: the groups whose Players it
   * wrote note their organizers, and a group it created starts its log.
   */
  if (ctx.open.voiceCount) {
    for (const groupId of new Set([...touched.players, ...touched.created])) {
      noteOrganizers(ctx.db, groupId, ctx.now, touched.created.has(groupId))
    }
  }
  for (const id of new Set([...competitions, ...competitionsTouched(ctx, data)])) {
    settleCompetition(ctx, id)
  }
  writeHistory(name, ctx, data, before)
  return [...written]
}

export type MockBackend = {
  /**
   * Close the polls past their deadline, and the awards' votes of their
   * championships past their days (`closeDuePolls`), in the groups the
   * reader belongs to, as the server does before answering: the mock's HTTP
   * layer calls it on each request. Nobody signed in, or a reader in no group,
   * closes nothing. Returns how many it closed.
   */
  closeDuePolls: (actorId: string | null) => number
  /** `POST /api/v1/commands/{name}` */
  execute: (name: string, body: unknown, actorId: string | null) => ApiResponse
  /** `POST /api/v1/queries/{name}`: a named query, scoped to its caller (`queries.ts`). */
  query: (name: string, input: unknown, actorId: string | null) => QueryResponse
  /**
   * The same, for a device that may hold the answer: a query that names its
   * subjects carries an `ETag`, and `ifNoneMatch` naming it answers `304`
   * (`query-subjects.ts`). The mock computes the answer from its whole store.
   */
  taggedQuery: (
    name: string,
    input: unknown,
    actorId: string | null,
    ifNoneMatch: string | null,
  ) => Promise<TaggedQueryResponse>
  /** `PUT /api/v1/files/{id}` */
  upload: (
    file: {
      id: string
      groupId: string | null
      name: string | null
      contentType: string | null
      bytes: ArrayBuffer
    },
    actorId: string | null,
  ) => Promise<ApiResponse>
  /** `GET /api/v1/files/{id}` */
  download: (id: string) => Promise<StoredFile | undefined>
  /** `PUT /api/v1/photos/{id}` */
  uploadPhoto: (
    photo: {
      id: string
      playerId: string | null
      contentType: string | null
      bytes: ArrayBuffer
    },
    actorId: string | null,
  ) => Promise<ApiResponse>
  /** `GET /api/v1/photos/{id}`. Photos and files share one store: their ids never collide. */
  downloadPhoto: (id: string) => Promise<StoredFile | undefined>
  /**
   * `POST /api/v1/photos/{id}/copy`: another group's picture of a Player,
   * copied as a new photo `id` of the Player `playerId` about to be started
   * from it (`addPlayers` `from`), its bytes copied in `files`. Idempotent on
   * the id, like an upload.
   */
  copyPhoto: (copy: PhotoCopy, actorId: string | null) => Promise<ApiResponse>
  /**
   * The checks of a copy, writing nothing: the photo whose bytes to copy, a
   * repeat, or why not. For the API's file store, which copies the bytes
   * itself and then asks `recordPhotoCopy`.
   */
  admitPhotoCopy: (
    copy: PhotoCopy,
    actorId: string | null,
  ) => { refused: ApiResponse } | { repeated: true } | { source: string; contentType: string }
  /** The row of a copy whose bytes the API's file store already holds under the new id. */
  recordPhotoCopy: (copy: PhotoCopy, actorId: string | null) => ApiResponse
  /** `PUT /api/v1/media/{id}` */
  uploadMedia: (
    file: {
      id: string
      groupId: string | null
      venueId: string | null
      contentType: string | null
      bytes: ArrayBuffer
    },
    actorId: string | null,
  ) => Promise<ApiResponse>
  /** `GET /api/v1/media/{id}`, whole: the HTTP layer answers a range from it. */
  downloadMedia: (id: string) => Promise<StoredFile | undefined>
  /**
   * `POST /api/v1/uploads`: whether this file, of the size declared, may be
   * uploaded directly (204), or why not. Writes nothing; a repeat of a file
   * this person already uploaded is let through, its confirmation is a no-op.
   */
  admitUpload: (declared: UploadDeclaration, actorId: string | null) => ApiResponse
  /**
   * `POST /api/v1/uploads/confirm`: the row of a file whose bytes the API's
   * file store already holds, `declared.size` being the size it holds. The
   * same checks again: what was allowed when it was signed may not be now.
   */
  recordUpload: (declared: UploadDeclaration, actorId: string | null) => ApiResponse
  /**
   * `POST /api/v1/subjects` (docs/design/data-loading.md section 4): each
   * subject whole or since a version. Answers 404 where the backend keeps no
   * subject log (the API reads its own from Postgres).
   */
  subjects: (body: unknown, actorId: string | null) => Promise<BodyResponse<SubjectsAnswer>>
  /**
   * The subjects of `GET /api/v1/changes` (section 7, the poll): what moved
   * after `since` that this reader hears, cut by their channels as the API
   * cuts it, and the public channel of the championship page `publicAt`
   * names, signed out or not; only the keys a client of `feed` parses (1
   * when absent). `everything` when the log was started again after `since`.
   */
  movedSince: (
    since: number,
    actorId: string | null,
    asked?: { publicAt?: string; feed?: number },
  ) => { seq: number; epoch: string; moved?: Moved[]; everything?: true } | undefined
  /**
   * `POST /api/v1/commands`: the waiting commands in order, each applied or
   * refused on its own, with what each wrote into which subject.
   */
  executeBatch: (
    body: unknown,
    actorId: string | null,
  ) => Promise<BodyResponse<{ outcomes: BatchOutcome[] }>>
  /** `GET /api/v1/{resource}?subject=history:<group>`: a page of a group's history, newest first. */
  historyPage: (
    resource: string,
    query: {
      subject: string
      before: string | null
      limit: number
      /** The request's other parameters, where its filters are (`historyFilterOf`). */
      params: { getAll: (name: string) => string[] }
    },
    actorId: string | null,
  ) => Promise<BodyResponse<{ rows: unknown[]; next: string | null }>>
}

/** What an upload's checks found: why not, a repeat of the same upload, or the row to write. */
type Admitted<Row> = { refused: ApiResponse } | { repeated: true } | { row: Row }

export type StoredFile = { bytes: ArrayBuffer; contentType: string }

/** A copy of a photo (`copyPhoto`): the new photo's id, whose it will be, and whose to copy. */
export type PhotoCopy = { id: string; playerId: string | null; from: string | null }

/**
 * Where uploaded bytes are kept, apart from the rows: IndexedDB in the browser,
 * memory under Node. Stands in for the file storage adapter (section 8).
 */
export type FileStore = {
  put: (id: string, file: StoredFile) => Promise<void>
  get: (id: string) => Promise<StoredFile | undefined>
}

export function memoryFileStore(): FileStore {
  const files = new Map<string, StoredFile>()
  return {
    put(id, file) {
      files.set(id, file)
      return Promise.resolve()
    },
    get: (id) => Promise.resolve(files.get(id)),
  }
}

/**
 * The mock of the worker's outbox signals: which resources changed, never the
 * data (docs/architecture.md section 9).
 */
export type SignalPublisher = { publish: (changed: readonly ResourceName[]) => void }

export function createMockBackend(options: {
  db: Db
  now: () => Date
  newId: () => string
  signals?: SignalPublisher
  files?: FileStore
  /**
   * Let identity verification and a payer's own Pix pass as the prototype
   * fakes them (`Context.simulatedChecks`). Off unless asked for: only the
   * prototype in the browser turns it on.
   */
  simulatedChecks?: boolean
  /** Mint a person's code here, ignoring the one sent (`Context.mintsCodes`): the API does. */
  mintsCodes?: boolean
  /** The areas open here. Each is closed unless asked for: the prototype opens what it shows. */
  open?: Partial<OpenAreas>
  /** Keep subjects and versions in this log, and answer `subjects` and command batches from it. */
  subjectLog?: SubjectLog
  /**
   * Watch every command's reads against its entry in `commandScopes`
   * (`@repo/rules` `guardStore`, C22.8). Absent: not watched.
   */
  scopeGuard?: ScopeGuardOptions
  /**
   * The answers to the questions about the whole store, given by a runner
   * that holds only part of it (the scoped runner, C22.8 step 5): with them,
   * nothing is answered from `db`, which would answer wrong over a part.
   * Absent: answered from `db` (`memoryProbes`, `memoryFacts`).
   */
  ports?: { probes: Probes; facts: Facts }
}): MockBackend {
  const recorder =
    options.subjectLog === undefined ? undefined : recordingDb(options.db, options.subjectLog)
  const db = recorder?.db ?? options.db
  const files = options.files ?? memoryFileStore()
  const simulatedChecks = options.simulatedChecks === true
  const open: OpenAreas = {
    bookings: options.open?.bookings === true,
    erasures: options.open?.erasures === true,
    voiceCount: options.open?.voiceCount === true,
  }
  const mintsCodes = options.mintsCodes === true

  function at(): Instant {
    return Instant.parse(options.now().toISOString())
  }

  function signedIn(actorId: string | null): Actor | undefined {
    return actorFrom(db, actorId)
  }

  /** Stores a file's row: the bytes are already kept, in `files` or in the API's file store. */
  function record(changed: readonly ResourceName[], put: () => void): ApiResponse {
    put()
    db.commit()
    options.signals?.publish(changed)
    return { status: 204 }
  }

  /*
   * Whether a file may be kept, and its row if so: the checks of an upload,
   * shared by the `PUT` (the size is its bytes'), a direct upload's ticket
   * (the size declared) and its confirmation (the size the file store holds).
   * Writes nothing.
   */

  /**
   * Whether another kind of file holds this id. The bytes are kept by id alone
   * (`store_files`, the bucket's keys), so an id is one file whatever its kind:
   * taken as another kind, it would read the bytes already there (C26.2).
   */
  function takenAsOtherKind(kind: 'attachments' | 'photos' | 'mediaFiles', id: string): boolean {
    const kinds = ['attachments', 'photos', 'mediaFiles'] as const
    return kinds.some((other) => other !== kind && db.get(other, id) !== undefined)
  }

  function admitAttachment(
    file: { id: string; groupId: string | null; name: string | null; contentType: string | null },
    size: number,
    actorId: string | null,
  ): Admitted<Row<'attachments'>> {
    const actor = signedIn(actorId)
    if (actor === undefined) {
      return { refused: refusal('unauthenticated', 'Uploading needs a signed-in player') }
    }
    const declared = AttachmentUpload.safeParse({
      groupId: file.groupId,
      name: file.name,
      contentType: file.contentType,
    })
    const id = AttachmentId.safeParse(file.id)
    if (!declared.success || !id.success) {
      return { refused: refusal('invalid', 'Not a file we accept') }
    }
    if (size === 0 || size > maxAttachmentBytes) {
      return { refused: refusal('invalid', 'The file is too big') }
    }
    const group = db.get('groups', declared.data.groupId)
    if (!group) return { refused: refusal('notFound', 'Group not found') }
    if (standingIn(db, group.id, actor) === 'outsider') {
      return { refused: refusal('forbidden', 'Not a member of this group') }
    }
    const uploader = playerIn(db, group.id, actor)
    if (takenAsOtherKind('attachments', id.data)) {
      return { refused: refusal('conflict', 'This file id is taken') }
    }
    /* Idempotent on the id, like a command: the same upload twice is one file. */
    const existing = db.get('attachments', id.data)
    if (existing) {
      return existing.uploadedBy === uploader
        ? { repeated: true }
        : { refused: refusal('conflict', 'This file id is taken') }
    }
    return { row: { ...declared.data, id: id.data, size, uploadedBy: uploader, at: at() } }
  }

  function admitPhoto(
    photo: { id: string; playerId: string | null; contentType: string | null },
    size: number,
    actorId: string | null,
  ): Admitted<Row<'photos'>> {
    const actor = signedIn(actorId)
    if (actor === undefined) {
      return { refused: refusal('unauthenticated', 'Uploading needs a signed-in player') }
    }
    const declared = PhotoUpload.safeParse({
      playerId: photo.playerId,
      contentType: photo.contentType,
    })
    const id = PhotoId.safeParse(photo.id)
    if (!declared.success || !id.success) {
      return { refused: refusal('invalid', 'Not a photo we accept') }
    }
    if (size === 0 || size > maxPhotoBytes) {
      return { refused: refusal('invalid', 'The photo is too big') }
    }
    /*
     * A player about to be added has no row yet: `addPlayers` checks the photo
     * is theirs. One who exists may be pictured by themself or an organizer.
     */
    const player = db.get('players', declared.data.playerId)
    if (player) {
      const ctx: Context = { db, actor, now: at(), newId: options.newId, simulatedChecks, open }
      if (!mayEditPlayer(ctx, player)) return { refused: refusal('forbidden', 'Not your profile') }
      if (!mayHavePhoto(player, ctx.now)) {
        return { refused: refusal('invalid', 'No photos of a minor') }
      }
    }
    /* A group's picture of its Player is uploaded by the actor's Player there. */
    const uploader =
      player?.groupId === undefined ? namedOutside(actor) : playerIn(db, player.groupId, actor)
    if (takenAsOtherKind('photos', id.data)) {
      return { refused: refusal('conflict', 'This photo id is taken') }
    }
    /* Idempotent on the id, like a command: the same upload twice is one photo. */
    const existing = db.get('photos', id.data)
    if (existing) {
      return existing.uploadedBy === uploader
        ? { repeated: true }
        : { refused: refusal('conflict', 'This photo id is taken') }
    }
    return { row: { ...declared.data, id: id.data, size, uploadedBy: uploader, at: at() } }
  }

  /*
   * Another group's picture of a Player, for one about to be added from it
   * (`addPlayers` `from`; owner's decision 6, 2026-12-12): a new photo of its
   * own, the same bytes under a new id, so that removing either group's
   * picture never removes the other's. By who runs the roster of the group
   * copied from, as `from` is; never a minor's face.
   */
  function admitCopy(
    copy: PhotoCopy,
    actorId: string | null,
  ): { refused: ApiResponse } | { repeated: true } | { row: Row<'photos'>; source: Row<'photos'> } {
    const actor = signedIn(actorId)
    if (actor === undefined) {
      return { refused: refusal('unauthenticated', 'Copying a photo needs a signed-in player') }
    }
    const id = PhotoId.safeParse(copy.id)
    const playerId = PlayerId.safeParse(copy.playerId)
    const from = PlayerId.safeParse(copy.from)
    if (!id.success || !playerId.success || !from.success) {
      return { refused: refusal('invalid', 'Not a copy we accept') }
    }
    const source = db.get('players', from.data)
    const sourceGroup =
      source === undefined
        ? undefined
        : (source.groupId ?? membershipsOf(db).find((row) => row.playerId === source.id)?.groupId)
    /* A group they do not run is answered as no such Player, as `addPlayers` answers it. */
    if (
      source === undefined ||
      sourceGroup === undefined ||
      !can(standingIn(db, sourceGroup, actor), 'roster.edit')
    ) {
      return { refused: refusal('notFound', 'Player not found') }
    }
    const person = source.personId === undefined ? undefined : db.get('people', source.personId)
    if (isMinorOn(source, at()) || (person !== undefined && isMinorOn(person, at()))) {
      return { refused: refusal('invalid', 'No photos of a minor') }
    }
    const original = source.photo === undefined ? undefined : db.get('photos', source.photo)
    if (original === undefined) return { refused: refusal('notFound', 'No photo to copy') }
    const uploader = namedOutside(actor)
    if (takenAsOtherKind('photos', id.data)) {
      return { refused: refusal('conflict', 'This photo id is taken') }
    }
    /* Idempotent on the id, like an upload: the same copy twice is one photo. */
    const existing = db.get('photos', id.data)
    if (existing) {
      return existing.uploadedBy === uploader && existing.playerId === playerId.data
        ? { repeated: true }
        : { refused: refusal('conflict', 'This photo id is taken') }
    }
    if (db.get('players', playerId.data) !== undefined) {
      return { refused: refusal('invalid', 'A copy is for a player about to be added') }
    }
    return {
      source: original,
      row: {
        id: id.data,
        playerId: playerId.data,
        contentType: original.contentType,
        size: original.size,
        uploadedBy: uploader,
        at: at(),
      },
    }
  }

  function admitMedia(
    file: {
      id: string
      groupId: string | null
      venueId: string | null
      contentType: string | null
    },
    size: number,
    actorId: string | null,
  ): Admitted<Row<'mediaFiles'>> {
    const actor = signedIn(actorId)
    if (actor === undefined) {
      return { refused: refusal('unauthenticated', 'Uploading needs a signed-in player') }
    }
    /* Exactly one of the two says whose file it is. */
    const owner: unknown =
      file.groupId !== null && file.venueId === null
        ? { kind: 'group', groupId: file.groupId }
        : file.venueId !== null && file.groupId === null
          ? { kind: 'venue', venueId: file.venueId }
          : undefined
    const declared = MediaFileUpload.safeParse({ owner, contentType: file.contentType })
    const id = MediaFileIdSchema.safeParse(file.id)
    if (!declared.success || !id.success) {
      return { refused: refusal('invalid', 'Not a file we accept') }
    }
    if (size === 0 || size > maxMediaBytes(declared.data.contentType)) {
      return { refused: refusal('invalid', 'The file is too big') }
    }
    const refused = mayUpload(db, declared.data.owner, actor)
    if (refused) return { refused }
    const whose = declared.data.owner
    const uploader =
      whose.kind === 'group' ? playerIn(db, whose.groupId, actor) : namedOutside(actor)
    if (takenAsOtherKind('mediaFiles', id.data)) {
      return { refused: refusal('conflict', 'This file id is taken') }
    }
    /* Idempotent on the id, like a command: the same upload twice is one file. */
    const existing = db.get('mediaFiles', id.data)
    if (existing) {
      return existing.uploadedBy === uploader
        ? { repeated: true }
        : { refused: refusal('conflict', 'This file id is taken') }
    }
    return { row: { ...declared.data, id: id.data, size, uploadedBy: uploader, at: at() } }
  }

  /** The same checks for a file declared by a direct upload, of the size given. */
  function admitDeclared(
    declared: UploadDeclaration,
    actorId: string | null,
  ): Admitted<
    | { kind: 'file'; row: Row<'attachments'> }
    | { kind: 'photo'; row: Row<'photos'> }
    | { kind: 'media'; row: Row<'mediaFiles'> }
  > {
    if (declared.kind === 'file') {
      const admitted = admitAttachment(declared, declared.size, actorId)
      return 'row' in admitted ? { row: { kind: 'file', row: admitted.row } } : admitted
    }
    if (declared.kind === 'photo') {
      const admitted = admitPhoto(declared, declared.size, actorId)
      return 'row' in admitted ? { row: { kind: 'photo', row: admitted.row } } : admitted
    }
    const { owner } = declared
    const admitted = admitMedia(
      {
        id: declared.id,
        groupId: owner.kind === 'group' ? owner.groupId : null,
        venueId: owner.kind === 'venue' ? owner.venueId : null,
        contentType: declared.contentType,
      },
      declared.size,
      actorId,
    )
    return 'row' in admitted ? { row: { kind: 'media', row: admitted.row } } : admitted
  }

  const backend: MockBackend = {
    async upload(file, actorId) {
      db.sync()
      const admitted = admitAttachment(file, file.bytes.byteLength, actorId)
      if ('refused' in admitted) return admitted.refused
      if ('repeated' in admitted) return { status: 204 }
      await files.put(admitted.row.id, {
        bytes: file.bytes,
        contentType: admitted.row.contentType,
      })
      return record(['attachments'], () => {
        db.put('attachments', admitted.row)
      })
    },

    download: (id) => files.get(id),

    async uploadPhoto(photo, actorId) {
      db.sync()
      const admitted = admitPhoto(photo, photo.bytes.byteLength, actorId)
      if ('refused' in admitted) return admitted.refused
      if ('repeated' in admitted) return { status: 204 }
      await files.put(admitted.row.id, {
        bytes: photo.bytes,
        contentType: admitted.row.contentType,
      })
      return record(['photos'], () => {
        db.put('photos', admitted.row)
      })
    },

    downloadPhoto: (id) => files.get(id),

    async copyPhoto(copy, actorId) {
      db.sync()
      const admitted = admitCopy(copy, actorId)
      if ('refused' in admitted) return admitted.refused
      if ('repeated' in admitted) return { status: 204 }
      const bytes = await files.get(admitted.source.id)
      if (bytes === undefined) return refusal('notFound', 'No photo to copy')
      await files.put(admitted.row.id, {
        bytes: bytes.bytes,
        contentType: admitted.row.contentType,
      })
      return record(['photos'], () => {
        db.put('photos', admitted.row)
      })
    },

    admitPhotoCopy(copy, actorId) {
      db.sync()
      const admitted = admitCopy(copy, actorId)
      if ('refused' in admitted || 'repeated' in admitted) return admitted
      return { source: admitted.source.id, contentType: admitted.source.contentType }
    },

    recordPhotoCopy(copy, actorId) {
      db.sync()
      const admitted = admitCopy(copy, actorId)
      if ('refused' in admitted) return admitted.refused
      if ('repeated' in admitted) return { status: 204 }
      return record(['photos'], () => {
        db.put('photos', admitted.row)
      })
    },

    async uploadMedia(file, actorId) {
      db.sync()
      const admitted = admitMedia(file, file.bytes.byteLength, actorId)
      if ('refused' in admitted) return admitted.refused
      if ('repeated' in admitted) return { status: 204 }
      await files.put(admitted.row.id, {
        bytes: file.bytes,
        contentType: admitted.row.contentType,
      })
      return record(['mediaFiles'], () => {
        db.put('mediaFiles', admitted.row)
      })
    },

    admitUpload(declared, actorId) {
      db.sync()
      const admitted = admitDeclared(declared, actorId)
      return 'refused' in admitted ? admitted.refused : { status: 204 }
    },

    recordUpload(declared, actorId) {
      db.sync()
      const admitted = admitDeclared(declared, actorId)
      if ('refused' in admitted) return admitted.refused
      if ('repeated' in admitted) return { status: 204 }
      const { row } = admitted
      if (row.kind === 'file') {
        return record(['attachments'], () => {
          db.put('attachments', row.row)
        })
      }
      if (row.kind === 'photo') {
        return record(['photos'], () => {
          db.put('photos', row.row)
        })
      }
      return record(['mediaFiles'], () => {
        db.put('mediaFiles', row.row)
      })
    },

    downloadMedia: (id) => files.get(id),

    query(name, input, actorId) {
      db.sync()
      return answerQuery(db, options.now(), name, input, actorId)
    },

    async taggedQuery(name, input, actorId, ifNoneMatch) {
      db.sync()
      const log = options.subjectLog
      const actor = actorFrom(db, actorId)
      if (log === undefined || actor === undefined || !isTaggedQuery(name, input)) {
        return await contentTagged(
          name,
          answerQuery(db, options.now(), name, input, actorId),
          ifNoneMatch,
        )
      }
      const now = options.now()
      return await answerQueryBySubject(
        mockSubjectSource(db, log),
        mockSubjectReader(db, actor, Instant.parse(now.toISOString())),
        name,
        input,
        ifNoneMatch,
        now,
        db,
      )
    },

    closeDuePolls(actorId) {
      if (actorId === null) return 0
      db.sync()
      const scope = { groups: readerOf(db, actorId).groups }
      if (!hasDuePolls(db, at(), scope)) return 0
      const closed = closeDuePolls(db, at(), scope, open.voiceCount)
      db.commit()
      /* A championship's awards' vote closes with the polls (C30.6). */
      options.signals?.publish(['polls', 'competitions'])
      return closed
    },

    execute(name, body, actorId) {
      if (!isCommand(name)) return refusal('notFound', `Unknown command: ${name}`)
      const envelope = CommandEnvelope.safeParse(body)
      if (!envelope.success) return refusal('invalid', 'Malformed command envelope')
      const input = commands[name].input.safeParse(envelope.data.input)
      if (!input.success) {
        return refusal('invalid', input.error.issues.map((issue) => issue.message).join('; '))
      }
      db.sync()
      const actor = actorFrom(db, actorId)
      if (actorId !== null && actor === undefined) {
        return refusal('unauthenticated', 'Unknown actor')
      }
      if (actor === undefined && !('anonymous' in commands[name])) {
        return refusal('unauthenticated', 'This action needs a signed-in player')
      }
      /* Idempotency: this caller's command id, already applied, is acknowledged, not repeated. */
      if (wasApplied(db, actorId, envelope.data.commandId)) return { status: 204 }
      /* What was deleted is not there for anyone; restoring looks at its own target. */
      if (!restores.has(name) && namesHidden(input.data, keyedHidden(db))) {
        return refusal('notFound', 'Not found: it was deleted')
      }
      let written: ResourceName[]
      try {
        written = run(
          name,
          {
            db,
            actor,
            now: Instant.parse(options.now().toISOString()),
            newId: options.newId,
            simulatedChecks,
            mintsCodes,
            open,
            ...(options.scopeGuard === undefined ? {} : { guard: options.scopeGuard }),
            ...options.ports,
          },
          input.data,
        )
      } catch (error) {
        if (error instanceof Refusal) return refusal(error.code, error.message)
        throw error
      }
      db.markProcessed(processedKey(actorId, envelope.data.commandId))
      db.commit()
      options.signals?.publish(written)
      return { status: 204 }
    },

    async subjects(body, actorId) {
      const log = options.subjectLog
      if (log === undefined) return refused('notFound', 'This backend keeps no subjects')
      const request = SubjectsRequest.safeParse(body)
      if (!request.success) {
        return refused('invalid', request.error.issues.map((issue) => issue.message).join('; '))
      }
      db.sync()
      const actor = actorFrom(db, actorId)
      if (actor === undefined) return refused('unauthenticated', 'This needs a signed-in player')
      const answer = await answerSubjects(
        mockSubjectSource(db, log),
        mockSubjectReader(db, actor, Instant.parse(options.now().toISOString())),
        request.data,
      )
      return { status: 200, body: answer }
    },

    movedSince(since, actorId, asked = {}) {
      const { publicAt, feed = 1 } = asked
      const log = options.subjectLog
      if (log === undefined) return undefined
      db.sync()
      const head = log.seq()
      if (since > head) return { seq: head, epoch: log.epoch, everything: true }
      const actor = actorFrom(db, actorId)
      function visible<Name extends ResourceName>(name: Name): Row<Name>[] {
        return visibleRows(db, name)
      }
      const shown = publicAt === undefined ? undefined : publicChannelAt(visible, publicAt)
      const channels = [
        ...(actor === undefined ? [] : readerChannels(readerOf(db, actor))),
        ...(shown === undefined ? [] : [shown]),
      ]
      if (channels.length === 0) return { seq: head, epoch: log.epoch, moved: [] }
      const moved = log.movedBetween(since, head).flatMap((one) => {
        const valid = Moved.safeParse(one)
        return valid.success && knownToFeed(valid.data.subject, feed) ? [valid.data] : []
      })
      return { seq: head, epoch: log.epoch, moved: heardBy(moved, channels, lookupIn(db)) }
    },

    async historyPage(resource, query, actorId) {
      const log = options.subjectLog
      if (log === undefined) return refused('notFound', 'This backend keeps no subjects')
      db.sync()
      const actor = actorFrom(db, actorId)
      if (actor === undefined) return refused('unauthenticated', 'This needs a signed-in player')
      const filter = isHistoryResource(resource) ? historyFilterOf(resource, query.params) : {}
      if (filter === undefined) return refused('invalid', 'Not a filter this history takes')
      const page = await answerHistoryPage(
        mockSubjectSource(db, log),
        mockSubjectReader(db, actor, Instant.parse(options.now().toISOString())),
        resource,
        query.subject,
        query.before,
        query.limit,
        filter,
      )
      if (page.status === 200) return page
      return page.status === 400
        ? refused('invalid', 'Not a page of a history subject')
        : refused('notFound', 'No such subject')
    },

    async executeBatch(body, actorId) {
      const log = options.subjectLog
      if (recorder === undefined || log === undefined) {
        return refused('notFound', 'This backend keeps no subjects')
      }
      const batch = CommandBatch.safeParse(body)
      if (!batch.success) {
        return refused('invalid', batch.error.issues.map((issue) => issue.message).join('; '))
      }
      /* In order, each refused on its own as one command would be (section 6). */
      const outcomes: BatchOutcome[] = []
      const written = new Map<number, WroteUncut[]>()
      for (const command of batch.data.commands) {
        recorder.wrote()
        const answered = backend.execute(
          command.name,
          { commandId: command.commandId, input: command.input },
          actorId,
        )
        if (answered.status === 204) {
          written.set(outcomes.length, recorder.wrote())
          outcomes.push({ outcome: 'applied', commandId: command.commandId, wrote: [] })
        } else {
          const error = 'body' in answered ? ApiError.safeParse(answered.body) : undefined
          outcomes.push({
            outcome: 'refused',
            commandId: command.commandId,
            status: answered.status,
            error: error?.success ? error.data.error : { code: 'invalid', message: 'Refused' },
          })
        }
      }
      /* Cut for the sender at one moment, after the batch, as the API does. */
      const actor = actorFrom(db, actorId)
      if (actor !== undefined && written.size > 0) {
        const source = mockSubjectSource(db, log)
        const reader = mockSubjectReader(db, actor, Instant.parse(options.now().toISOString()))
        for (const [index, outcome] of outcomes.entries()) {
          const rows = written.get(index)
          if (outcome.outcome === 'applied' && rows !== undefined) {
            outcome.wrote = await wroteFor(source, reader, rows)
          }
        }
      }
      return { status: 200, body: { outcomes } }
    },
  }
  return backend
}
