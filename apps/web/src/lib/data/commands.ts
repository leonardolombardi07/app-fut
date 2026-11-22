import { ApiRequestError, type CommandOptions } from '@repo/api-client'
import {
  AttendanceId,
  CompetitionId,
  GroupId,
  InviteId,
  LedgerEntryId,
  MatchEventId,
  MatchId,
  MembershipId,
  OpenCallId,
  PlayerId,
  PollId,
  SessionId,
  TeamId,
  VouchId,
  commands,
  lastUndoable,
  resourceNames,
  type Billing,
  type CardEvent,
  type CommandInput,
  type CommandName,
  type EntryRule,
  type GameFormat,
  type GoalEvent,
  type InviteRequirement,
  type Kit,
  type MatchEvent,
  type MemberRole,
  type Position,
} from '@repo/domain'
import { api, ensureBackend } from './backend'
import { newId, now } from './clock'
import { collections, refresh } from './collections'
import { reportFailure } from './errors'
import { currentPlayerId } from './persona'

/*
 * Write side. Every mutation in the app is one of these named commands, sent to
 * the API through the typed client. Components never touch a collection.
 *
 * Commands never throw into event handlers. They resolve to a value on success
 * and to `undefined` on failure, after reporting the failure to the shell.
 *
 * Two write styles, on purpose:
 * - Confirmed first (default): wait for the API, then refresh. Money, trust and
 *   anything with rules behave this way; nothing is shown before it is true.
 * - Optimistic (session-day events only): the event row is written locally at
 *   once, then sent. The row the client writes is the row the server stores,
 *   because events carry the client's own id, time and sequence.
 */

type SendOptions = CommandOptions & {
  /**
   * The rows were already written locally, identical to what the API stores.
   * Skip the refresh on success: under latency, reloading after one command
   * would drop the local rows of the commands still in flight behind it.
   */
  optimistic?: boolean
}

/** Send a command, then refresh what it touches. Resolves to whether it was applied. */
async function send<Name extends CommandName>(
  name: Name,
  input: CommandInput<Name>,
  options: SendOptions = {},
): Promise<boolean> {
  const { optimistic = false, ...commandOptions } = options
  try {
    await ensureBackend()
    await api.command(name, input, commandOptions)
    if (!optimistic) await refresh(commands[name].touches)
    return true
  } catch (error) {
    reportFailure(error)
    /*
     * Replace whatever is on screen with what the API really has. A conflict or
     * a missing row means this client's picture is stale, so everything reloads.
     */
    const stale =
      error instanceof ApiRequestError && (error.code === 'conflict' || error.code === 'notFound')
    await refresh(stale ? resourceNames : commands[name].touches).catch(() => undefined)
    return false
  }
}

/** Fire an optimistic command in the background; a failure is reported and rolls the rows back. */
function sendOptimistic<Name extends CommandName>(name: Name, input: CommandInput<Name>): void {
  void send(name, input, { optimistic: true })
}

/* ---------------------------- Groups and members --------------------------- */

export async function createGroup(input: {
  name: string
  format: GameFormat
  playersPerTeam: number
  weekday: number
  startTime: string
  dropInFee: number
  monthlyFee: number
  venueId: string
}): Promise<GroupId | undefined> {
  const groupId = GroupId.parse(newId())
  const applied = await send('createGroup', { ...input, groupId, membershipId: newId() })
  return applied ? groupId : undefined
}

/** Add people to a group as guests without accounts; they claim their profile later. */
export async function addPlayers(input: {
  groupId: string
  players: { name: string; position?: Position }[]
}): Promise<PlayerId[] | undefined> {
  const players = input.players.map((person) => ({
    ...person,
    playerId: PlayerId.parse(newId()),
    membershipId: MembershipId.parse(newId()),
  }))
  const applied = await send('addPlayers', { groupId: input.groupId, players })
  return applied ? players.map((person) => person.playerId) : undefined
}

export function updateMember(input: {
  membershipId: string
  role?: MemberRole
  billing?: Billing
  position?: Position
  nickname?: string | null
}): Promise<boolean> {
  return send('updateMember', input)
}

export function removeMember(input: { membershipId: string }): Promise<boolean> {
  return send('removeMember', input)
}

export function setEntryPolicy(input: { groupId: string; policy: EntryRule }): Promise<boolean> {
  return send('setEntryPolicy', input)
}

export function setAdminRating(input: { membershipId: string; rating: number }): Promise<boolean> {
  return send('setAdminRating', input)
}

export async function createInvite(input: {
  groupId: string
  sessionId?: string
  requires: InviteRequirement
}): Promise<InviteId | undefined> {
  const inviteId = InviteId.parse(newId().slice(0, 8))
  const applied = await send('createInvite', { ...input, inviteId })
  return applied ? inviteId : undefined
}

/**
 * What an invite link does on first use: create a guest Player with no account,
 * add them to the group, and record their answer. Sent with no actor at all.
 */
export async function joinByInvite(input: {
  inviteId: string
  name: string
  goalkeeper: boolean
  answer: 'in' | 'out'
  sessionId?: string
  phoneConfirmed: boolean
}): Promise<PlayerId | undefined> {
  const playerId = PlayerId.parse(newId())
  const applied = await send(
    'joinByInvite',
    { ...input, playerId, membershipId: newId(), attendanceId: newId() },
    { actor: null },
  )
  return applied ? playerId : undefined
}

/* --------------------------------- Sessions -------------------------------- */

export async function createSession(input: {
  groupId: string
  venueId: string
  startsAt: string
  capacity: number
  courtCost: number
}): Promise<SessionId | undefined> {
  const sessionId = SessionId.parse(newId())
  const applied = await send('createSession', { ...input, sessionId })
  return applied ? sessionId : undefined
}

export function updateSession(input: {
  sessionId: string
  startsAt?: string
  capacity?: number
}): Promise<boolean> {
  return send('updateSession', input)
}

export function cancelSession(input: { sessionId: string }): Promise<boolean> {
  return send('cancelSession', input)
}

/**
 * Record a player's answer. Changing an answer re-stamps the time, so someone
 * who drops out and comes back goes to the end of the line.
 */
export function answerSession(
  input: { sessionId: string; playerId: string; answer: 'in' | 'out' },
  /** A link-in guest has no account: the request goes out with no actor. */
  options: { asLinkGuest?: boolean } = {},
): Promise<boolean> {
  return send(
    'answerSession',
    { ...input, attendanceId: newId() },
    options.asLinkGuest === true ? { actor: null } : undefined,
  )
}

/** Optimistic: on court, the tap has to answer at once. */
export async function markPresence(input: {
  attendanceId: string
  present: boolean
}): Promise<boolean> {
  const attendanceId = AttendanceId.parse(input.attendanceId)
  const current = collections().attendances.get(attendanceId)
  if (current)
    await collections().attendances.utils.writeUpdate({ ...current, present: input.present })
  return send('markPresence', { attendanceId, present: input.present }, { optimistic: true })
}

export function startSession(input: { sessionId: string }): Promise<boolean> {
  return send('startSession', input)
}

/** Close the session and open the best-player poll for everyone who was there. */
export function finishSession(input: { sessionId: string }): Promise<boolean> {
  return send('finishSession', { sessionId: input.sessionId, pollId: PollId.parse(newId()) })
}

/** Replace the session's teams. Teams within a session are throwaway. */
export function saveTeams(input: {
  sessionId: string
  teams: { name: string; kit: Kit; playerIds: string[] }[]
}): Promise<boolean> {
  return send('saveTeams', {
    sessionId: input.sessionId,
    teams: input.teams.map((team) => ({ ...team, teamId: TeamId.parse(newId()) })),
  })
}

/* --------------------------------- Matches --------------------------------- */

export async function startSessionMatch(input: {
  sessionId: string
  homeTeamId: string
  awayTeamId: string
}): Promise<MatchId | undefined> {
  const matchId = MatchId.parse(newId())
  const applied = await send('startSessionMatch', { ...input, matchId, at: now() })
  return applied ? matchId : undefined
}

export function startMatch(input: { matchId: string }): Promise<boolean> {
  return send('startMatch', { matchId: input.matchId, at: now() })
}

export function finishMatch(input: { matchId: string }): Promise<boolean> {
  return send('finishMatch', { matchId: input.matchId, at: now() })
}

function eventsOf(matchId: MatchId): MatchEvent[] {
  return collections().matchEvents.toArray.filter((event) => event.matchId === matchId)
}

/** Identity and ordering for a new event logged on this device. */
function stamp(matchId: MatchId) {
  const seq = eventsOf(matchId).reduce((max, event) => Math.max(max, event.seq), -1) + 1
  return {
    id: MatchEventId.parse(newId()),
    matchId,
    at: now(),
    seq,
    recordedBy: currentPlayerId(),
    source: 'admin' as const,
    status: 'official' as const,
  }
}

/** Optimistic. Resolves to the new event's id as soon as it is on screen. */
export async function recordGoal(input: {
  matchId: string
  teamId: string
  scorerId?: string
  assistId?: string
}): Promise<MatchEventId> {
  const base = stamp(MatchId.parse(input.matchId))
  const event: GoalEvent = {
    ...base,
    type: 'goal',
    teamId: TeamId.parse(input.teamId),
    ...(input.scorerId === undefined ? {} : { scorerId: PlayerId.parse(input.scorerId) }),
    ...(input.assistId === undefined ? {} : { assistId: PlayerId.parse(input.assistId) }),
  }
  await collections().matchEvents.utils.writeInsert(event)
  sendOptimistic('recordGoal', {
    eventId: event.id,
    matchId: event.matchId,
    at: event.at,
    seq: event.seq,
    teamId: event.teamId,
    ...(event.scorerId === undefined ? {} : { scorerId: event.scorerId }),
    ...(event.assistId === undefined ? {} : { assistId: event.assistId }),
  })
  return event.id
}

/** Optimistic. */
export async function recordCard(input: {
  matchId: string
  teamId: string
  playerId: string
  card: 'yellow' | 'red'
}): Promise<void> {
  const base = stamp(MatchId.parse(input.matchId))
  const event: CardEvent = {
    ...base,
    type: 'card',
    teamId: TeamId.parse(input.teamId),
    playerId: PlayerId.parse(input.playerId),
    card: input.card,
  }
  await collections().matchEvents.utils.writeInsert(event)
  sendOptimistic('recordCard', {
    eventId: event.id,
    matchId: event.matchId,
    at: event.at,
    seq: event.seq,
    teamId: event.teamId,
    playerId: event.playerId,
    card: event.card,
  })
}

/** Optimistic. Cancels the latest event of a match by appending a `void`. Resolves to false if nothing to undo. */
export async function undoLastEvent(input: { matchId: string }): Promise<boolean> {
  const matchId = MatchId.parse(input.matchId)
  const target = lastUndoable(eventsOf(matchId))
  if (!target) return false
  const base = stamp(matchId)
  await collections().matchEvents.utils.writeInsert({ ...base, type: 'void', targetId: target.id })
  sendOptimistic('voidEvent', {
    eventId: base.id,
    matchId,
    at: base.at,
    seq: base.seq,
    targetId: target.id,
  })
  return true
}

/**
 * Optimistic. Say who scored a goal that was logged as score only. The log is
 * append-only, so this voids the original and appends a goal with the scorer in
 * the same position.
 */
export async function attributeGoal(input: { eventId: string; scorerId: string }): Promise<void> {
  const original = collections().matchEvents.get(MatchEventId.parse(input.eventId))
  if (original?.type !== 'goal') return
  const base = stamp(original.matchId)
  const goalId = MatchEventId.parse(newId())
  const scorerId = PlayerId.parse(input.scorerId)
  await collections().matchEvents.utils.writeInsert([
    { ...base, type: 'void', targetId: original.id },
    { ...original, id: goalId, recordedBy: base.recordedBy, scorerId },
  ])
  sendOptimistic('attributeGoal', {
    eventId: base.id,
    matchId: original.matchId,
    at: base.at,
    seq: base.seq,
    targetId: original.id,
    goalId,
    scorerId,
  })
}

/** Knockout only: say who goes through after a draw. The score does not change. */
export function recordDecider(input: { matchId: string; teamId: string }): Promise<boolean> {
  const base = stamp(MatchId.parse(input.matchId))
  return send('recordDecider', {
    eventId: base.id,
    matchId: base.matchId,
    at: base.at,
    seq: base.seq,
    teamId: input.teamId,
  })
}

/** Say that a score-only goal was yours. It counts once a teammate or the organizer confirms. */
export function claimGoal(input: { matchId: string; goalId: string }): Promise<boolean> {
  const base = stamp(MatchId.parse(input.matchId))
  return send('claimGoal', {
    eventId: base.id,
    matchId: base.matchId,
    at: base.at,
    seq: base.seq,
    targetId: input.goalId,
  })
}

/** Confirm or reject someone's claim. Confirmed first: stats change only when the API agrees. */
export function settleClaim(input: {
  matchId: string
  claimId: string
  decision: 'confirm' | 'reject'
}): Promise<boolean> {
  const base = stamp(MatchId.parse(input.matchId))
  return send(input.decision === 'confirm' ? 'confirmClaim' : 'rejectClaim', {
    eventId: base.id,
    matchId: base.matchId,
    at: base.at,
    seq: base.seq,
    targetId: input.claimId,
  })
}

/* ---------------------------------- Ledger --------------------------------- */

export function registerPayment(input: {
  groupId: string
  playerId: string
  amount: number
  method: 'pix' | 'cash'
}): Promise<boolean> {
  return send('registerPayment', { ...input, entryId: LedgerEntryId.parse(newId()) })
}

export function addCharge(input: {
  groupId: string
  playerId: string
  amount: number
  reason: 'monthly' | 'dropIn' | 'courtSplit' | 'other'
  sessionId?: string
}): Promise<boolean> {
  return send('addCharge', { ...input, entryId: LedgerEntryId.parse(newId()) })
}

/** Correct a wrong entry by appending its reversal. The original stays in the log. */
export function reverseEntry(input: { targetId: string }): Promise<boolean> {
  return send('reverseEntry', { targetId: input.targetId, entryId: LedgerEntryId.parse(newId()) })
}

/** Charge the drop-in fee to every drop-in player present, once per session. */
export function chargeDropIns(input: { sessionId: string }): Promise<boolean> {
  return send('chargeDropIns', input)
}

/** Charge this month's fee to every monthly member who has not been charged for it yet. */
export function chargeMonthly(input: { groupId: string; period: string }): Promise<boolean> {
  return send('chargeMonthly', input)
}

/** Split the court cost evenly among everyone present, once per session. */
export function splitCourt(input: { sessionId: string }): Promise<boolean> {
  return send('splitCourt', input)
}

/* ------------------------------ Polls and trust ---------------------------- */

export function castVote(input: { pollId: string; choiceId: string }): Promise<boolean> {
  return send('castVote', input)
}

/** One anonymous rating per rater and player; rating again replaces the earlier one. */
export function ratePeer(input: {
  groupId: string
  playerId: string
  value: number
}): Promise<boolean> {
  return send('ratePeer', input)
}

export function vouchFor(input: { groupId: string; playerId: string }): Promise<boolean> {
  return send('vouchFor', { ...input, vouchId: VouchId.parse(newId()) })
}

/** Mock of phone confirmation: turns a guest into a claimed profile. */
export function claimProfile(
  input: { playerId: string },
  options: { asLinkGuest?: boolean } = {},
): Promise<boolean> {
  return send('claimProfile', input, options.asLinkGuest === true ? { actor: null } : undefined)
}

/** Mock of the identity check: we would store only the result, never the document. */
export function verifyIdentity(input: { playerId: string }): Promise<boolean> {
  return send('verifyIdentity', input)
}

/* -------------------------------- Discovery -------------------------------- */

export function openCall(input: {
  groupId: string
  sessionId: string
  role: 'goalkeeper' | 'outfield'
  spots: number
  pays?: number
  policy: EntryRule
}): Promise<boolean> {
  return send('openCall', { ...input, callId: OpenCallId.parse(newId()) })
}

export function applyToCall(input: { callId: string }): Promise<boolean> {
  return send('applyToCall', input)
}

/** Accepting an applicant also confirms them in the session, and closes a full call. */
export function decideApplication(input: {
  callId: string
  playerId: string
  decision: 'accepted' | 'declined'
}): Promise<boolean> {
  return send('decideApplication', { ...input, attendanceId: AttendanceId.parse(newId()) })
}

/* ------------------------------- Competitions ------------------------------ */

/** Create a league (round-robin) or a cup (knockout); the API schedules the matches. */
export async function createCompetition(input: {
  name: string
  format: GameFormat
  template: 'league' | 'cup'
  groupId?: string
  teams: { name: string; kit: Kit }[]
}): Promise<CompetitionId | undefined> {
  const competitionId = CompetitionId.parse(newId())
  const applied = await send('createCompetition', {
    ...input,
    competitionId,
    teams: input.teams.map((team) => ({ ...team, teamId: TeamId.parse(newId()) })),
  })
  return applied ? competitionId : undefined
}
