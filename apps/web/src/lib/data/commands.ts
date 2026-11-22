import {
  AttendanceId,
  Centavos,
  CompetitionId,
  EntryRule,
  GameFormat,
  GroupId,
  InviteId,
  InviteRequirement,
  Kit,
  LedgerEntryId,
  MatchEventId,
  MatchId,
  MembershipId,
  OpenCallId,
  PlayerId,
  PollId,
  Position,
  SessionId,
  TeamId,
  VenueId,
  VouchId,
  generateRoundRobin,
  lastUndoable,
} from '@repo/domain'
import { z } from 'zod'
import { newId, now } from './clock'
import { collections } from './collections'

/*
 * Write side. Every mutation in the app is one of these named commands: a
 * Zod-validated input, then writes to the collections. Components never touch a
 * collection directly. In the depth phase each command becomes an API call with
 * the same input, so these schemas are the first draft of the contract.
 *
 * Match events and ledger entries are only ever inserted, never updated.
 */

const minute = 60_000

/** The next sequence number for a match's event log on this device. */
function nextSeq(matchId: MatchId): number {
  const events = collections().matchEvents.toArray.filter((event) => event.matchId === matchId)
  return events.reduce((max, event) => Math.max(max, event.seq), -1) + 1
}

/* ---------------------------------- Groups --------------------------------- */

const CreateGroup = z.object({
  name: z.string().trim().min(2),
  format: GameFormat,
  playersPerTeam: z.number().int().min(2).max(11),
  weekday: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  dropInFee: Centavos,
  monthlyFee: Centavos,
  venueId: VenueId,
  adminId: PlayerId,
})

export function createGroup(input: z.input<typeof CreateGroup>): GroupId {
  const data = CreateGroup.parse(input)
  const groupId = GroupId.parse(newId())
  const { adminId, ...group } = data
  collections().groups.insert({
    ...group,
    id: groupId,
    entryPolicy: { kind: 'open' },
    createdAt: now(),
  })
  collections().memberships.insert({
    id: MembershipId.parse(newId()),
    groupId,
    playerId: adminId,
    role: 'admin',
    billing: 'monthly',
    adminRating: 3,
    joinedAt: now(),
  })
  return groupId
}

const AddPlayers = z.object({
  groupId: GroupId,
  invitedBy: PlayerId,
  players: z
    .array(z.object({ name: z.string().trim().min(2), position: Position.optional() }))
    .min(1),
})

/** Add people to a group as guests without accounts; they claim their profile later. */
export function addPlayers(input: z.input<typeof AddPlayers>): PlayerId[] {
  const data = AddPlayers.parse(input)
  return data.players.map((person) => {
    const playerId = PlayerId.parse(newId())
    collections().players.insert({
      id: playerId,
      name: person.name,
      position: person.position ?? 'midfielder',
      account: { kind: 'guest' },
      ageBand: 'adult',
    })
    collections().memberships.insert({
      id: MembershipId.parse(newId()),
      groupId: data.groupId,
      playerId,
      role: 'guest',
      billing: 'dropIn',
      adminRating: 3,
      invitedBy: data.invitedBy,
      joinedAt: now(),
    })
    return playerId
  })
}

const SetEntryPolicy = z.object({ groupId: GroupId, policy: EntryRule })

export function setEntryPolicy(input: z.input<typeof SetEntryPolicy>): void {
  const data = SetEntryPolicy.parse(input)
  collections().groups.update(data.groupId, (draft) => {
    draft.entryPolicy = data.policy
  })
}

const SetAdminRating = z.object({
  membershipId: MembershipId,
  rating: z.number().min(1).max(5).multipleOf(0.5),
})

export function setAdminRating(input: z.input<typeof SetAdminRating>): void {
  const data = SetAdminRating.parse(input)
  collections().memberships.update(data.membershipId, (draft) => {
    draft.adminRating = data.rating
  })
}

const CreateInvite = z.object({
  groupId: GroupId,
  sessionId: SessionId.optional(),
  requires: InviteRequirement,
  createdBy: PlayerId,
})

export function createInvite(input: z.input<typeof CreateInvite>): InviteId {
  const data = CreateInvite.parse(input)
  const id = InviteId.parse(newId().slice(0, 8))
  collections().invites.insert({
    id,
    groupId: data.groupId,
    ...(data.sessionId === undefined ? {} : { sessionId: data.sessionId }),
    requires: data.requires,
    maxUses: 30,
    uses: 0,
    expiresAt: z.iso
      .datetime()
      .brand<'Instant'>()
      .parse(new Date(Date.now() + 7 * 24 * 60 * minute).toISOString()),
    createdBy: data.createdBy,
  })
  return id
}

/* --------------------------------- Sessions -------------------------------- */

const CreateSession = z.object({
  groupId: GroupId,
  venueId: VenueId,
  startsAt: z.iso.datetime(),
  capacity: z.number().int().positive(),
  courtCost: Centavos,
})

export function createSession(input: z.input<typeof CreateSession>): SessionId {
  const data = CreateSession.parse(input)
  const id = SessionId.parse(newId())
  collections().sessions.insert({ ...data, id, status: 'scheduled' })
  return id
}

const AnswerSession = z.object({
  sessionId: SessionId,
  playerId: PlayerId,
  answer: z.enum(['in', 'out']),
})

/**
 * Record a player's answer. Changing an answer re-stamps the time, so someone
 * who drops out and comes back goes to the end of the line.
 */
export function answerSession(input: z.input<typeof AnswerSession>): void {
  const data = AnswerSession.parse(input)
  const existing = collections().attendances.toArray.find(
    (row) => row.sessionId === data.sessionId && row.playerId === data.playerId,
  )
  if (existing) {
    if (existing.answer === data.answer) return
    collections().attendances.update(existing.id, (draft) => {
      draft.answer = data.answer
      draft.answeredAt = now()
    })
    return
  }
  collections().attendances.insert({
    id: AttendanceId.parse(newId()),
    sessionId: data.sessionId,
    playerId: data.playerId,
    answer: data.answer,
    answeredAt: now(),
    present: null,
  })
}

const MarkPresence = z.object({ attendanceId: AttendanceId, present: z.boolean() })

export function markPresence(input: z.input<typeof MarkPresence>): void {
  const data = MarkPresence.parse(input)
  collections().attendances.update(data.attendanceId, (draft) => {
    draft.present = data.present
  })
}

const SetSessionStatus = z.object({
  sessionId: SessionId,
  status: z.enum(['scheduled', 'live', 'finished', 'cancelled']),
})

export function setSessionStatus(input: z.input<typeof SetSessionStatus>): void {
  const data = SetSessionStatus.parse(input)
  collections().sessions.update(data.sessionId, (draft) => {
    draft.status = data.status
  })
}

const SaveTeams = z.object({
  sessionId: SessionId,
  teams: z
    .array(z.object({ name: z.string().min(1), kit: Kit, playerIds: z.array(PlayerId) }))
    .min(2),
})

/** Replace the session's teams. Teams within a session are throwaway. */
export function saveTeams(input: z.input<typeof SaveTeams>): void {
  const data = SaveTeams.parse(input)
  const teams = collections().teams
  const existing = teams.toArray.filter((team) => team.sessionId === data.sessionId)
  /* Keep ids stable per kit so matches already played still point at a team. */
  for (const team of data.teams) {
    const previous = existing.find((row) => row.kit === team.kit)
    if (previous) {
      teams.update(previous.id, (draft) => {
        draft.name = team.name
        draft.playerIds = team.playerIds
      })
    } else {
      teams.insert({ ...team, id: TeamId.parse(newId()), sessionId: data.sessionId })
    }
  }
  /* Going from three teams to two: the dropped kit keeps its id but loses its players. */
  const kept = new Set(data.teams.map((team) => team.kit))
  for (const previous of existing) {
    if (kept.has(previous.kit)) continue
    teams.update(previous.id, (draft) => {
      draft.playerIds = []
    })
  }
}

/* --------------------------------- Matches --------------------------------- */

const StartSessionMatch = z.object({ sessionId: SessionId, homeTeamId: TeamId, awayTeamId: TeamId })

export function startSessionMatch(input: z.input<typeof StartSessionMatch>): MatchId {
  const data = StartSessionMatch.parse(input)
  const id = MatchId.parse(newId())
  collections().matches.insert({
    id,
    context: { kind: 'session', sessionId: data.sessionId },
    homeTeamId: data.homeTeamId,
    awayTeamId: data.awayTeamId,
    status: 'live',
    startedAt: now(),
  })
  return id
}

const MatchRef = z.object({ matchId: MatchId })

export function startMatch(input: z.input<typeof MatchRef>): void {
  const data = MatchRef.parse(input)
  collections().matches.update(data.matchId, (draft) => {
    draft.status = 'live'
    draft.startedAt = now()
  })
}

export function finishMatch(input: z.input<typeof MatchRef>): void {
  const data = MatchRef.parse(input)
  collections().matches.update(data.matchId, (draft) => {
    draft.status = 'finished'
    draft.endedAt = now()
  })
}

const RecordGoal = z.object({
  matchId: MatchId,
  teamId: TeamId,
  recordedBy: PlayerId,
  scorerId: PlayerId.optional(),
  assistId: PlayerId.optional(),
})

export function recordGoal(input: z.input<typeof RecordGoal>): MatchEventId {
  const data = RecordGoal.parse(input)
  const id = MatchEventId.parse(newId())
  collections().matchEvents.insert({
    id,
    matchId: data.matchId,
    at: now(),
    seq: nextSeq(data.matchId),
    recordedBy: data.recordedBy,
    source: 'admin',
    status: 'official',
    type: 'goal',
    teamId: data.teamId,
    ...(data.scorerId === undefined ? {} : { scorerId: data.scorerId }),
    ...(data.assistId === undefined ? {} : { assistId: data.assistId }),
  })
  return id
}

const UndoLastEvent = z.object({ matchId: MatchId, recordedBy: PlayerId })

/** Cancel the latest event of a match by appending a `void`. Returns false if nothing to undo. */
export function undoLastEvent(input: z.input<typeof UndoLastEvent>): boolean {
  const data = UndoLastEvent.parse(input)
  const events = collections().matchEvents.toArray.filter((event) => event.matchId === data.matchId)
  const target = lastUndoable(events)
  if (!target) return false
  collections().matchEvents.insert({
    id: MatchEventId.parse(newId()),
    matchId: data.matchId,
    at: now(),
    seq: nextSeq(data.matchId),
    recordedBy: data.recordedBy,
    source: 'admin',
    status: 'official',
    type: 'void',
    targetId: target.id,
  })
  return true
}

/* ---------------------------------- Ledger --------------------------------- */

const RegisterPayment = z.object({
  groupId: GroupId,
  playerId: PlayerId,
  amount: Centavos.refine((value) => value > 0),
  method: z.enum(['pix', 'cash']),
  recordedBy: PlayerId,
})

export function registerPayment(input: z.input<typeof RegisterPayment>): void {
  const data = RegisterPayment.parse(input)
  collections().ledger.insert({
    ...data,
    id: LedgerEntryId.parse(newId()),
    at: now(),
    kind: 'payment',
  })
}

const AddCharge = z.object({
  groupId: GroupId,
  playerId: PlayerId,
  amount: Centavos.refine((value) => value > 0),
  reason: z.enum(['monthly', 'dropIn', 'courtSplit', 'other']),
  sessionId: SessionId.optional(),
  recordedBy: PlayerId,
})

export function addCharge(input: z.input<typeof AddCharge>): void {
  const data = AddCharge.parse(input)
  const { sessionId, ...charge } = data
  collections().ledger.insert({
    ...charge,
    ...(sessionId === undefined ? {} : { sessionId }),
    id: LedgerEntryId.parse(newId()),
    at: now(),
    kind: 'charge',
  })
}

const ReverseEntry = z.object({
  groupId: GroupId,
  playerId: PlayerId,
  entryId: LedgerEntryId,
  recordedBy: PlayerId,
})

/** Correct a wrong entry by appending its reversal. The original stays in the log. */
export function reverseEntry(input: z.input<typeof ReverseEntry>): void {
  const data = ReverseEntry.parse(input)
  collections().ledger.insert({
    id: LedgerEntryId.parse(newId()),
    groupId: data.groupId,
    playerId: data.playerId,
    at: now(),
    recordedBy: data.recordedBy,
    kind: 'reversal',
    reversesId: data.entryId,
  })
}

/* ------------------------------ Polls and trust ---------------------------- */

const CastVote = z.object({ pollId: PollId, voterId: PlayerId, choiceId: PlayerId })

export function castVote(input: z.input<typeof CastVote>): void {
  const data = CastVote.parse(input)
  collections().polls.update(data.pollId, (draft) => {
    draft.votes = [
      ...draft.votes.filter((vote) => vote.voterId !== data.voterId),
      { voterId: data.voterId, choiceId: data.choiceId },
    ]
  })
}

const RatePeer = z.object({
  groupId: GroupId,
  raterId: PlayerId,
  playerId: PlayerId,
  value: z.number().min(1).max(5).multipleOf(0.5),
})

/** One anonymous rating per rater and player; rating again replaces the earlier one. */
export function ratePeer(input: z.input<typeof RatePeer>): void {
  const data = RatePeer.parse(input)
  const key = `${data.groupId}:${data.raterId}:${data.playerId}` as const
  if (collections().peerRatings.has(key)) {
    collections().peerRatings.update(key, (draft) => {
      draft.value = data.value
    })
  } else {
    collections().peerRatings.insert(data)
  }
}

const VouchFor = z.object({ groupId: GroupId, voucherId: PlayerId, playerId: PlayerId })

export function vouchFor(input: z.input<typeof VouchFor>): void {
  const data = VouchFor.parse(input)
  collections().vouches.insert({ ...data, id: VouchId.parse(newId()), at: now() })
}

const PlayerRef = z.object({ playerId: PlayerId })

/** Mock of phone confirmation: turns a guest into a claimed profile. */
export function claimProfile(input: z.input<typeof PlayerRef>): void {
  const data = PlayerRef.parse(input)
  collections().players.update(data.playerId, (draft) => {
    if (draft.account.kind === 'guest') {
      draft.account = { kind: 'claimed', identityVerified: false }
    }
  })
}

/** Mock of the identity check: we would store only the result, never the document. */
export function verifyIdentity(input: z.input<typeof PlayerRef>): void {
  const data = PlayerRef.parse(input)
  collections().players.update(data.playerId, (draft) => {
    draft.account = { kind: 'claimed', identityVerified: true }
  })
}

/* -------------------------------- Discovery -------------------------------- */

const OpenACall = z.object({
  groupId: GroupId,
  sessionId: SessionId,
  role: z.enum(['goalkeeper', 'outfield']),
  spots: z.number().int().positive(),
  pays: Centavos.optional(),
  policy: EntryRule,
})

export function openCall(input: z.input<typeof OpenACall>): OpenCallId {
  const data = OpenACall.parse(input)
  const id = OpenCallId.parse(newId())
  const { pays, ...call } = data
  collections().openCalls.insert({
    ...call,
    ...(pays === undefined ? {} : { pays }),
    id,
    status: 'open',
    applications: [],
  })
  return id
}

const ApplyToCall = z.object({ callId: OpenCallId, playerId: PlayerId })

export function applyToCall(input: z.input<typeof ApplyToCall>): void {
  const data = ApplyToCall.parse(input)
  collections().openCalls.update(data.callId, (draft) => {
    if (draft.applications.some((application) => application.playerId === data.playerId)) return
    draft.applications = [
      ...draft.applications,
      { playerId: data.playerId, status: 'pending', at: now() },
    ]
  })
}

const DecideApplication = z.object({
  callId: OpenCallId,
  playerId: PlayerId,
  decision: z.enum(['accepted', 'declined']),
})

/** Accepting an applicant also confirms them in the session, and closes a full call. */
export function decideApplication(input: z.input<typeof DecideApplication>): void {
  const data = DecideApplication.parse(input)
  const call = collections().openCalls.get(data.callId)
  if (!call) return
  collections().openCalls.update(data.callId, (draft) => {
    draft.applications = draft.applications.map((application) =>
      application.playerId === data.playerId
        ? { ...application, status: data.decision }
        : application,
    )
    const accepted = draft.applications.filter((a) => a.status === 'accepted').length
    if (accepted >= draft.spots) draft.status = 'filled'
  })
  if (data.decision === 'accepted') {
    answerSession({ sessionId: call.sessionId, playerId: data.playerId, answer: 'in' })
  }
}

/* ------------------------------- Competitions ------------------------------ */

const CreateCompetition = z.object({
  name: z.string().trim().min(2),
  format: GameFormat,
  groupId: GroupId.optional(),
  teams: z.array(z.object({ name: z.string().trim().min(2), kit: Kit })).min(2),
})

/** Create a single round-robin league and schedule every pairing. */
export function createCompetition(input: z.input<typeof CreateCompetition>): CompetitionId {
  const data = CreateCompetition.parse(input)
  const id = CompetitionId.parse(newId())
  const teams = data.teams.map((team) => ({ ...team, id: TeamId.parse(newId()), playerIds: [] }))
  collections().competitions.insert({
    id,
    name: data.name,
    ...(data.groupId === undefined ? {} : { groupId: data.groupId }),
    format: data.format,
    template: 'league',
    status: 'running',
    points: { win: 3, draw: 1, loss: 0 },
    teams,
  })
  generateRoundRobin(teams.map((team) => team.id)).forEach((pairings, roundIndex) => {
    for (const pairing of pairings) {
      collections().matches.insert({
        id: MatchId.parse(newId()),
        context: { kind: 'competition', competitionId: id, round: roundIndex + 1 },
        homeTeamId: pairing.home,
        awayTeamId: pairing.away,
        status: 'scheduled',
      })
    }
  })
  return id
}

/* --------------------------------- Invites --------------------------------- */

const JoinByInvite = z.object({
  inviteId: InviteId,
  name: z.string().trim().min(2),
  goalkeeper: z.boolean(),
  answer: z.enum(['in', 'out']),
  /** For a group-level invite: the session the person is answering for. */
  sessionId: SessionId.optional(),
})

/**
 * What an invite link does on first use: create a guest Player with no account,
 * add them to the group, and record their answer for the session.
 */
export function joinByInvite(input: z.input<typeof JoinByInvite>): PlayerId {
  const data = JoinByInvite.parse(input)
  const invite = collections().invites.get(data.inviteId)
  if (!invite) throw new Error('Invite not found')
  const [playerId] = addPlayers({
    groupId: invite.groupId,
    invitedBy: invite.createdBy,
    players: [{ name: data.name, ...(data.goalkeeper ? { position: 'goalkeeper' as const } : {}) }],
  })
  if (playerId === undefined) throw new Error('Player was not created')
  collections().invites.update(data.inviteId, (draft) => {
    draft.uses += 1
  })
  const sessionId = invite.sessionId ?? data.sessionId
  if (sessionId !== undefined) {
    answerSession({ sessionId, playerId, answer: data.answer })
  }
  return playerId
}

/* ------------------------------- Session day ------------------------------- */

const AttributeGoal = z.object({ eventId: MatchEventId, scorerId: PlayerId, recordedBy: PlayerId })

/**
 * Say who scored a goal that was logged as score only. The log is append-only,
 * so this voids the original and appends a goal with the scorer in the same position.
 */
export function attributeGoal(input: z.input<typeof AttributeGoal>): void {
  const data = AttributeGoal.parse(input)
  const original = collections().matchEvents.get(data.eventId)
  if (original?.type !== 'goal') return
  collections().matchEvents.insert({
    id: MatchEventId.parse(newId()),
    matchId: original.matchId,
    at: now(),
    seq: nextSeq(original.matchId),
    recordedBy: data.recordedBy,
    source: 'admin',
    status: 'official',
    type: 'void',
    targetId: original.id,
  })
  collections().matchEvents.insert({
    id: MatchEventId.parse(newId()),
    matchId: original.matchId,
    /* Same time and sequence as the original, so the goal keeps its place in the log. */
    at: original.at,
    seq: original.seq,
    recordedBy: data.recordedBy,
    source: 'admin',
    status: 'official',
    type: 'goal',
    teamId: original.teamId,
    scorerId: data.scorerId,
  })
}

const ChargeDropIns = z.object({ sessionId: SessionId, recordedBy: PlayerId })

/** Charge the drop-in fee to every drop-in player present, once per session. Returns how many. */
export function chargeDropIns(input: z.input<typeof ChargeDropIns>): number {
  const data = ChargeDropIns.parse(input)
  const session = collections().sessions.get(data.sessionId)
  if (!session) return 0
  const group = collections().groups.get(session.groupId)
  if (!group || group.dropInFee <= 0) return 0
  const dropIns = new Set(
    collections()
      .memberships.toArray.filter((m) => m.groupId === group.id && m.billing === 'dropIn')
      .map((m) => m.playerId),
  )
  const alreadyCharged = new Set(
    collections()
      .ledger.toArray.filter((e) => e.kind === 'charge' && e.sessionId === session.id)
      .map((e) => e.playerId),
  )
  const present = collections().attendances.toArray.filter(
    (a) => a.sessionId === session.id && a.answer === 'in' && a.present !== false,
  )
  let charged = 0
  for (const attendance of present) {
    if (!dropIns.has(attendance.playerId) || alreadyCharged.has(attendance.playerId)) continue
    addCharge({
      groupId: group.id,
      playerId: attendance.playerId,
      amount: group.dropInFee,
      reason: 'dropIn',
      sessionId: session.id,
      recordedBy: data.recordedBy,
    })
    charged += 1
  }
  return charged
}

const FinishSession = z.object({ sessionId: SessionId })

/** Close the session and open the best-player poll for everyone who was there. */
export function finishSession(input: z.input<typeof FinishSession>): void {
  const data = FinishSession.parse(input)
  setSessionStatus({ sessionId: data.sessionId, status: 'finished' })
  const hasPoll = collections().polls.toArray.some((poll) => poll.sessionId === data.sessionId)
  if (!hasPoll) {
    collections().polls.insert({
      id: PollId.parse(newId()),
      sessionId: data.sessionId,
      kind: 'bestPlayer',
      status: 'open',
      votes: [],
    })
  }
}
