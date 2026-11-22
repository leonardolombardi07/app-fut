import {
  CommandEnvelope,
  Instant,
  LedgerEntryId,
  MatchId,
  OverrideId,
  balances,
  can,
  championOf,
  claimPermissions,
  claimsOf,
  commands,
  computeRecords,
  decidedWinner,
  deriveBracket,
  evaluateEntry,
  generateRoundRobin,
  inviteState,
  pendingPairings,
  resources,
  ruleForStanding,
  showUpHistory,
  splitEvenly,
  trustProfileOf,
  type Action,
  type ApiError,
  type ApiErrorCode,
  type CommandData,
  type CommandName,
  type CompetitionId,
  type GroupId,
  type Match,
  type MatchEvent,
  type MatchEventId,
  type PlayerId,
  type ResourceName,
  type Row,
  type SessionId,
  type Standing,
  type TeamId,
} from '@repo/domain'
import { type Db } from './db'

/*
 * The mock server's behaviour: reads and commands over the store, with the
 * same validation, authorization and idempotency a real API must have. Rule
 * logic comes from @repo/domain; only the storage and the transport are fake.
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
  /** The authenticated player, or `undefined` for a request with no session. */
  actor: PlayerId | undefined
  now: Instant
  newId: () => string
}

type Handler<Name extends CommandName> = (ctx: Context, input: CommandData<Name>) => void

function found<T>(value: T | undefined, what: string): T {
  return value ?? refuse('notFound', `${what} not found`)
}

function signedIn(ctx: Context): PlayerId {
  return ctx.actor ?? refuse('unauthenticated', 'This action needs a signed-in player')
}

function standingOf(ctx: Context, groupId: GroupId, playerId: PlayerId | undefined): Standing {
  if (playerId === undefined) return 'outsider'
  const membership = ctx.db
    .rows('memberships')
    .find((row) => row.groupId === groupId && row.playerId === playerId)
  return membership?.role ?? 'outsider'
}

/** Refuse unless the actor may perform `action` in the group. */
function allow(ctx: Context, groupId: GroupId, action: Action): PlayerId {
  const actor = signedIn(ctx)
  if (!can(standingOf(ctx, groupId, actor), action)) {
    refuse('forbidden', `Not allowed: ${action}`)
  }
  return actor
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

/** The facts an entry policy can ask about one person in one group. */
function trustProfile(ctx: Context, groupId: GroupId, playerId: PlayerId) {
  const { db } = ctx
  const sessions = db.rows('sessions').filter((session) => session.groupId === groupId)
  const sessionIds = new Set<SessionId>(sessions.map((session) => session.id))
  const matches = db
    .rows('matches')
    .filter((match) => match.context.kind === 'session' && sessionIds.has(match.context.sessionId))
  const matchIds = new Set(matches.map((match) => match.id))
  const eventsByMatch = new Map<MatchId, MatchEvent[]>()
  for (const event of db.rows('matchEvents')) {
    if (!matchIds.has(event.matchId)) continue
    eventsByMatch.set(event.matchId, [...(eventsByMatch.get(event.matchId) ?? []), event])
  }
  const lineups = new Map<TeamId, readonly PlayerId[]>(
    db
      .rows('teams')
      .filter((team) => sessionIds.has(team.sessionId))
      .map((team) => [team.id, team.playerIds]),
  )
  const finished = new Set(
    sessions.filter((session) => session.status === 'finished').map((session) => session.id),
  )
  return trustProfileOf({
    player: found(db.get('players', playerId), 'Player'),
    vouched: db
      .rows('vouches')
      .some((vouch) => vouch.groupId === groupId && vouch.playerId === playerId),
    games: computeRecords(matches, lineups, eventsByMatch).get(playerId)?.games ?? 0,
    history: showUpHistory(playerId, db.rows('attendances'), finished),
    balance:
      balances(db.rows('ledger').filter((entry) => entry.groupId === groupId)).get(playerId) ?? 0,
  })
}

function eventBase(
  ctx: Context,
  input: { eventId: MatchEventId; matchId: MatchId; at: Instant; seq: number },
) {
  const match = found(ctx.db.get('matches', input.matchId), 'Match')
  const recordedBy = allowMatch(ctx, match)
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

/** Who played for a team: a session team or a competition team. */
function lineupOf(ctx: Context, teamId: TeamId): readonly PlayerId[] {
  const sessionTeam = ctx.db.get('teams', teamId)
  if (sessionTeam) return sessionTeam.playerIds
  for (const competition of ctx.db.rows('competitions')) {
    const team = competition.teams.find((row) => row.id === teamId)
    if (team) return team.playerIds
  }
  return []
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
  const actor = signedIn(ctx)
  const match = found(ctx.db.get('matches', input.matchId), 'Match')
  const claim = found(ctx.db.get('matchEvents', input.targetId), 'Claim')
  if (claim.type !== 'claim' || claim.matchId !== match.id)
    refuse('conflict', 'Not a claim of this match')
  const events = ctx.db.rows('matchEvents').filter((event) => event.matchId === match.id)
  const state = claimsOf(events).find((row) => row.event.id === claim.id)?.state
  if (state !== 'pending') refuse('conflict', 'This claim was already settled')

  const groupId =
    match.context.kind === 'session'
      ? found(ctx.db.get('sessions', match.context.sessionId), 'Session').groupId
      : found(ctx.db.get('competitions', match.context.competitionId), 'Competition').groupId
  const operatesBoard =
    groupId !== undefined && can(standingOf(ctx, groupId, actor), 'board.operate')
  const allowed = claimPermissions({
    claim,
    onPitch: [...lineupOf(ctx, match.homeTeamId), ...lineupOf(ctx, match.awayTeamId)],
    playerId: actor,
    operatesBoard,
  })
  if (!allowed[type]) refuse('forbidden', `Not allowed to ${type} this claim`)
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

/**
 * Bring a cup up to date with its results: schedule every pairing whose two
 * teams are now known, and close the competition once the final is decided.
 * The bracket itself is derived, never stored.
 */
function advanceCup(ctx: Context, competitionId: CompetitionId): void {
  const competition = found(ctx.db.get('competitions', competitionId), 'Competition')
  const matches = ctx.db
    .rows('matches')
    .filter(
      (match) =>
        match.context.kind === 'competition' && match.context.competitionId === competitionId,
    )
  const matchIds = new Set(matches.map((match) => match.id))
  const eventsByMatch = new Map<MatchId, MatchEvent[]>()
  for (const event of ctx.db.rows('matchEvents')) {
    if (!matchIds.has(event.matchId)) continue
    eventsByMatch.set(event.matchId, [...(eventsByMatch.get(event.matchId) ?? []), event])
  }
  const bracket = deriveBracket(
    competition.teams.map((team) => team.id),
    matches,
    eventsByMatch,
  )
  for (const pairing of pendingPairings(bracket)) {
    ctx.db.put('matches', {
      id: MatchId.parse(ctx.newId()),
      context: {
        kind: 'competition',
        competitionId,
        round: pairing.round,
        slot: pairing.slot,
      },
      homeTeamId: pairing.home,
      awayTeamId: pairing.away,
      status: 'scheduled',
    })
  }
  if (championOf(bracket) !== undefined && competition.status !== 'finished') {
    ctx.db.put('competitions', { ...competition, status: 'finished' })
  }
}

function adminCount(ctx: Context, groupId: GroupId): number {
  return ctx.db.rows('memberships').filter((row) => row.groupId === groupId && row.role === 'admin')
    .length
}

const handlers: { [Name in CommandName]: Handler<Name> } = {
  createGroup(ctx, input) {
    const actor = signedIn(ctx)
    const { membershipId, groupId, ...group } = input
    ctx.db.put('groups', {
      ...group,
      id: groupId,
      entryPolicy: { kind: 'open' },
      createdAt: ctx.now,
    })
    ctx.db.put('memberships', {
      id: membershipId,
      groupId,
      playerId: actor,
      role: 'admin',
      billing: 'monthly',
      adminRating: 3,
      joinedAt: ctx.now,
    })
  },

  addPlayers(ctx, input) {
    const actor = allow(ctx, input.groupId, 'roster.edit')
    for (const person of input.players) {
      ctx.db.put('players', {
        id: person.playerId,
        name: person.name,
        position: person.position ?? 'midfielder',
        account: { kind: 'guest' },
        ageBand: 'adult',
      })
      ctx.db.put('memberships', {
        id: person.membershipId,
        groupId: input.groupId,
        playerId: person.playerId,
        role: 'guest',
        billing: 'dropIn',
        adminRating: 3,
        invitedBy: actor,
        joinedAt: ctx.now,
      })
    }
  },

  updateMember(ctx, input) {
    const membership = found(ctx.db.get('memberships', input.membershipId), 'Member')
    allow(ctx, membership.groupId, 'roster.edit')
    const demotesLastAdmin =
      membership.role === 'admin' &&
      input.role !== undefined &&
      input.role !== 'admin' &&
      adminCount(ctx, membership.groupId) === 1
    if (demotesLastAdmin) refuse('conflict', 'A group needs at least one organizer')
    ctx.db.put('memberships', {
      ...membership,
      ...(input.role === undefined ? {} : { role: input.role }),
      ...(input.billing === undefined ? {} : { billing: input.billing }),
    })
    if (input.position !== undefined || input.nickname !== undefined) {
      const player = found(ctx.db.get('players', membership.playerId), 'Player')
      const { nickname: currentNickname, ...rest } = player
      const nickname =
        input.nickname === undefined ? currentNickname : (input.nickname ?? undefined)
      ctx.db.put('players', {
        ...rest,
        ...(nickname === undefined ? {} : { nickname }),
        ...(input.position === undefined ? {} : { position: input.position }),
      })
    }
  },

  removeMember(ctx, input) {
    const membership = found(ctx.db.get('memberships', input.membershipId), 'Member')
    allow(ctx, membership.groupId, 'roster.edit')
    if (membership.role === 'admin' && adminCount(ctx, membership.groupId) === 1) {
      refuse('conflict', 'A group needs at least one organizer')
    }
    /* The Player and their history stay: only the membership ends. */
    ctx.db.remove('memberships', membership.id)
  },

  setEntryPolicy(ctx, input) {
    allow(ctx, input.groupId, 'policy.edit')
    const group = found(ctx.db.get('groups', input.groupId), 'Group')
    ctx.db.put('groups', { ...group, entryPolicy: input.policy })
  },

  setAdminRating(ctx, input) {
    const membership = found(ctx.db.get('memberships', input.membershipId), 'Member')
    allow(ctx, membership.groupId, 'ratings.edit')
    ctx.db.put('memberships', { ...membership, adminRating: input.rating })
  },

  createInvite(ctx, input) {
    const actor = allow(ctx, input.groupId, 'session.manage')
    ctx.db.put('invites', {
      id: input.inviteId,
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
    if (invite.requires !== 'nothing' && !input.phoneConfirmed) {
      refuse('forbidden', 'This invite asks for a confirmed phone')
    }
    ctx.db.put('players', {
      id: input.playerId,
      name: input.name,
      position: input.goalkeeper ? 'goalkeeper' : 'midfielder',
      account: input.phoneConfirmed
        ? { kind: 'claimed', identityVerified: false }
        : { kind: 'guest' },
      ageBand: 'adult',
    })
    ctx.db.put('memberships', {
      id: input.membershipId,
      groupId: invite.groupId,
      playerId: input.playerId,
      role: 'guest',
      billing: 'dropIn',
      adminRating: 3,
      invitedBy: invite.createdBy,
      joinedAt: ctx.now,
    })
    ctx.db.put('invites', { ...invite, uses: invite.uses + 1 })
    /* An invite is an explicit exception to the entry policy, so no policy check here. */
    const sessionId = invite.sessionId ?? input.sessionId
    if (sessionId !== undefined) {
      ctx.db.put('attendances', {
        id: input.attendanceId,
        sessionId,
        playerId: input.playerId,
        answer: input.answer,
        answeredAt: ctx.now,
        present: null,
      })
    }
  },

  createSession(ctx, input) {
    allow(ctx, input.groupId, 'session.manage')
    const { sessionId, ...session } = input
    ctx.db.put('sessions', { ...session, id: sessionId, status: 'scheduled' })
  },

  updateSession(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    if (session.status !== 'scheduled') refuse('conflict', 'Only a scheduled session can change')
    ctx.db.put('sessions', {
      ...session,
      ...(input.startsAt === undefined ? {} : { startsAt: input.startsAt }),
      ...(input.capacity === undefined ? {} : { capacity: input.capacity }),
    })
  },

  cancelSession(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    if (session.status !== 'scheduled')
      refuse('conflict', 'Only a scheduled session can be cancelled')
    ctx.db.put('sessions', { ...session, status: 'cancelled' })
  },

  answerSession(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    if (session.status !== 'scheduled') refuse('conflict', 'This session no longer takes answers')
    const group = found(ctx.db.get('groups', session.groupId), 'Group')
    const player = found(ctx.db.get('players', input.playerId), 'Player')
    const standing = standingOf(ctx, group.id, input.playerId)
    if (standing === 'outsider') refuse('forbidden', 'Not a member of this group')

    const actsForSelf = ctx.actor === input.playerId
    /* A link-in guest has no account yet: the link they hold is their only credential. */
    const linkGuest = ctx.actor === undefined && player.account.kind === 'guest'
    const manages = can(standingOf(ctx, group.id, ctx.actor), 'session.manage')
    if (!actsForSelf && !linkGuest && !manages) refuse('forbidden', 'Not your answer to give')

    const existing = ctx.db
      .rows('attendances')
      .find((row) => row.sessionId === session.id && row.playerId === input.playerId)
    if (existing?.answer === input.answer) return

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
          by: signedIn(ctx),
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
    ctx.db.put('sessions', { ...session, status: 'live' })
  },

  finishSession(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'board.operate')
    if (session.status === 'cancelled') refuse('conflict', 'A cancelled session cannot finish')
    ctx.db.put('sessions', { ...session, status: 'finished' })
    const hasPoll = ctx.db.rows('polls').some((poll) => poll.sessionId === session.id)
    if (!hasPoll) {
      ctx.db.put('polls', {
        id: input.pollId,
        sessionId: session.id,
        kind: 'bestPlayer',
        status: 'open',
        votes: [],
      })
    }
  },

  saveTeams(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'board.operate')
    const existing = ctx.db.rows('teams').filter((team) => team.sessionId === session.id)
    /* Ids stay stable per kit, so matches already played still point at a team. */
    for (const team of input.teams) {
      const previous = existing.find((row) => row.kit === team.kit)
      ctx.db.put('teams', {
        id: previous?.id ?? team.teamId,
        sessionId: session.id,
        name: team.name,
        kit: team.kit,
        playerIds: team.playerIds,
      })
    }
    const kept = new Set(input.teams.map((team) => team.kit))
    for (const previous of existing) {
      if (!kept.has(previous.kit)) ctx.db.put('teams', { ...previous, playerIds: [] })
    }
  },

  startSessionMatch(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'board.operate')
    ctx.db.put('matches', {
      id: input.matchId,
      context: { kind: 'session', sessionId: session.id },
      homeTeamId: input.homeTeamId,
      awayTeamId: input.awayTeamId,
      status: 'live',
      startedAt: input.at,
    })
  },

  startMatch(ctx, input) {
    const match = found(ctx.db.get('matches', input.matchId), 'Match')
    allowMatch(ctx, match)
    if (match.status !== 'scheduled') return
    ctx.db.put('matches', { ...match, status: 'live', startedAt: input.at })
  },

  finishMatch(ctx, input) {
    const match = found(ctx.db.get('matches', input.matchId), 'Match')
    allowMatch(ctx, match)
    if (match.status === 'finished') return
    const competition =
      match.context.kind === 'competition'
        ? ctx.db.get('competitions', match.context.competitionId)
        : undefined
    if (competition?.template === 'cup') {
      const events = ctx.db.rows('matchEvents').filter((event) => event.matchId === match.id)
      /* A knockout match cannot end level: someone has to go through. */
      if (decidedWinner(match, events) === undefined) {
        refuse('conflict', 'A knockout match needs a winner')
      }
    }
    ctx.db.put('matches', { ...match, status: 'finished', endedAt: input.at })
    if (competition?.template === 'cup') advanceCup(ctx, competition.id)
  },

  recordDecider(ctx, input) {
    const { match, base } = eventBase(ctx, input)
    if (input.teamId !== match.homeTeamId && input.teamId !== match.awayTeamId) {
      refuse('invalid', 'The decider must be one of the two teams')
    }
    ctx.db.put('matchEvents', { ...base, type: 'decider', teamId: input.teamId })
  },

  recordGoal(ctx, input) {
    const { base } = eventBase(ctx, input)
    ctx.db.put('matchEvents', {
      ...base,
      type: 'goal',
      teamId: input.teamId,
      ...(input.scorerId === undefined ? {} : { scorerId: input.scorerId }),
      ...(input.assistId === undefined ? {} : { assistId: input.assistId }),
    })
  },

  recordCard(ctx, input) {
    const { base } = eventBase(ctx, input)
    ctx.db.put('matchEvents', {
      ...base,
      type: 'card',
      teamId: input.teamId,
      playerId: input.playerId,
      card: input.card,
    })
  },

  voidEvent(ctx, input) {
    const { base } = eventBase(ctx, input)
    found(ctx.db.get('matchEvents', input.targetId), 'Event')
    ctx.db.put('matchEvents', { ...base, type: 'void', targetId: input.targetId })
  },

  attributeGoal(ctx, input) {
    const { base } = eventBase(ctx, input)
    const original = found(ctx.db.get('matchEvents', input.targetId), 'Event')
    if (original.type !== 'goal') refuse('conflict', 'Only a goal can be attributed')
    /* Append-only: void the score-only goal and append one with the scorer in its place. */
    ctx.db.put('matchEvents', { ...base, type: 'void', targetId: original.id })
    ctx.db.put('matchEvents', {
      ...base,
      id: input.goalId,
      at: original.at,
      seq: original.seq,
      type: 'goal',
      teamId: original.teamId,
      scorerId: input.scorerId,
      ...(input.assistId === undefined ? {} : { assistId: input.assistId }),
    })
  },

  claimGoal(ctx, input) {
    const claimant = signedIn(ctx)
    const match = found(ctx.db.get('matches', input.matchId), 'Match')
    const goal = found(ctx.db.get('matchEvents', input.targetId), 'Goal')
    if (goal.type !== 'goal' || goal.matchId !== match.id)
      refuse('conflict', 'Not a goal of this match')
    if (goal.scorerId !== undefined) refuse('conflict', 'This goal already has a scorer')
    /* Only someone who played for the scoring team can say the goal was theirs. */
    if (!lineupOf(ctx, goal.teamId).includes(claimant)) {
      refuse('forbidden', 'Only a player of the scoring team can claim this goal')
    }
    const events = ctx.db.rows('matchEvents').filter((event) => event.matchId === match.id)
    const open = claimsOf(events).some(
      (claim) => claim.event.targetId === goal.id && claim.state !== 'rejected',
    )
    if (open) refuse('conflict', 'This goal is already claimed')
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

  registerPayment(ctx, input) {
    const actor = signedIn(ctx)
    /*
     * Mock of the provider's webhook: a player "paying by Pix" confirms their own
     * payment. With a real provider only the webhook or an admin can do this.
     */
    const paysOwnPix = actor === input.playerId && input.method === 'pix'
    if (!paysOwnPix) allow(ctx, input.groupId, 'ledger.edit')
    const { entryId, ...payment } = input
    ctx.db.put('ledger', {
      ...payment,
      id: entryId,
      at: ctx.now,
      recordedBy: actor,
      kind: 'payment',
    })
  },

  addCharge(ctx, input) {
    const actor = allow(ctx, input.groupId, 'ledger.edit')
    const { entryId, sessionId, ...charge } = input
    ctx.db.put('ledger', {
      ...charge,
      ...(sessionId === undefined ? {} : { sessionId }),
      id: entryId,
      at: ctx.now,
      recordedBy: actor,
      kind: 'charge',
    })
  },

  reverseEntry(ctx, input) {
    const target = found(ctx.db.get('ledger', input.targetId), 'Entry')
    const actor = allow(ctx, target.groupId, 'ledger.edit')
    if (target.kind === 'reversal') refuse('conflict', 'A reversal cannot be reversed')
    const already = ctx.db
      .rows('ledger')
      .some((entry) => entry.kind === 'reversal' && entry.reversesId === target.id)
    if (already) refuse('conflict', 'This entry was already reversed')
    ctx.db.put('ledger', {
      id: input.entryId,
      groupId: target.groupId,
      playerId: target.playerId,
      at: ctx.now,
      recordedBy: actor,
      kind: 'reversal',
      reversesId: target.id,
    })
  },

  chargeDropIns(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    const actor = allow(ctx, session.groupId, 'ledger.edit')
    const group = found(ctx.db.get('groups', session.groupId), 'Group')
    if (group.dropInFee <= 0) return
    const dropIns = new Set(
      ctx.db
        .rows('memberships')
        .filter((row) => row.groupId === group.id && row.billing === 'dropIn')
        .map((row) => row.playerId),
    )
    const charged = new Set(
      ctx.db
        .rows('ledger')
        .filter((entry) => entry.kind === 'charge' && entry.sessionId === session.id)
        .map((entry) => entry.playerId),
    )
    for (const attendance of ctx.db.rows('attendances')) {
      const present =
        attendance.sessionId === session.id &&
        attendance.answer === 'in' &&
        attendance.present !== false
      if (!present || !dropIns.has(attendance.playerId) || charged.has(attendance.playerId))
        continue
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
      })
    }
  },

  chargeMonthly(ctx, input) {
    const actor = allow(ctx, input.groupId, 'ledger.edit')
    const group = found(ctx.db.get('groups', input.groupId), 'Group')
    if (group.monthlyFee <= 0) return
    const charged = new Set(
      ctx.db
        .rows('ledger')
        .filter(
          (entry) =>
            entry.groupId === group.id && entry.kind === 'charge' && entry.period === input.period,
        )
        .map((entry) => entry.playerId),
    )
    for (const membership of ctx.db.rows('memberships')) {
      const owes = membership.groupId === group.id && membership.billing === 'monthly'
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
      })
    }
  },

  splitCourt(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    const actor = allow(ctx, session.groupId, 'ledger.edit')
    if (session.courtCost <= 0) return
    const already = ctx.db
      .rows('ledger')
      .some(
        (entry) =>
          entry.kind === 'charge' &&
          entry.reason === 'courtSplit' &&
          entry.sessionId === session.id,
      )
    if (already) refuse('conflict', 'The court was already split for this session')
    const present = ctx.db
      .rows('attendances')
      .filter((row) => row.sessionId === session.id && row.answer === 'in' && row.present !== false)
      .sort((a, b) => a.answeredAt.localeCompare(b.answeredAt) || a.id.localeCompare(b.id))
    if (present.length === 0) refuse('conflict', 'Nobody was present to split the court')
    /* Shares differ by at most one centavo and always add up to the court cost. */
    const shares = splitEvenly(session.courtCost, present.length)
    present.forEach((attendance, index) => {
      const share = shares[index]
      if (share === undefined || share <= 0) return
      ctx.db.put('ledger', {
        id: LedgerEntryId.parse(ctx.newId()),
        groupId: session.groupId,
        playerId: attendance.playerId,
        at: ctx.now,
        recordedBy: actor,
        kind: 'charge',
        amount: share,
        reason: 'courtSplit',
        sessionId: session.id,
      })
    })
  },

  castVote(ctx, input) {
    const voter = signedIn(ctx)
    const poll = found(ctx.db.get('polls', input.pollId), 'Poll')
    if (poll.status !== 'open') refuse('conflict', 'This poll is closed')
    const session = found(ctx.db.get('sessions', poll.sessionId), 'Session')
    if (standingOf(ctx, session.groupId, voter) === 'outsider') {
      refuse('forbidden', 'Only the group votes')
    }
    ctx.db.put('polls', {
      ...poll,
      votes: [
        ...poll.votes.filter((vote) => vote.voterId !== voter),
        { voterId: voter, choiceId: input.choiceId },
      ],
    })
  },

  ratePeer(ctx, input) {
    const rater = signedIn(ctx)
    if (rater === input.playerId) refuse('forbidden', 'You cannot rate yourself')
    if (standingOf(ctx, input.groupId, rater) === 'outsider') {
      refuse('forbidden', 'Only teammates rate each other')
    }
    if (standingOf(ctx, input.groupId, input.playerId) === 'outsider') {
      refuse('notFound', 'Player is not in this group')
    }
    ctx.db.put('peerRatings', {
      groupId: input.groupId,
      raterId: rater,
      playerId: input.playerId,
      value: input.value,
    })
  },

  vouchFor(ctx, input) {
    const voucher = signedIn(ctx)
    const standing = standingOf(ctx, input.groupId, voucher)
    /* A guest cannot vouch: someone has to answer for them first. */
    if (standing !== 'admin' && standing !== 'member') refuse('forbidden', 'Only members vouch')
    if (voucher === input.playerId) refuse('forbidden', 'You cannot vouch for yourself')
    const already = ctx.db
      .rows('vouches')
      .some((vouch) => vouch.groupId === input.groupId && vouch.playerId === input.playerId)
    if (already) return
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
    if (ctx.actor !== undefined && ctx.actor !== player.id) refuse('forbidden', 'Not your profile')
    if (player.account.kind === 'claimed') return
    ctx.db.put('players', { ...player, account: { kind: 'claimed', identityVerified: false } })
  },

  verifyIdentity(ctx, input) {
    const actor = signedIn(ctx)
    if (actor !== input.playerId) refuse('forbidden', 'Not your profile')
    const player = found(ctx.db.get('players', input.playerId), 'Player')
    /* We store the result of the check, never the document. */
    ctx.db.put('players', { ...player, account: { kind: 'claimed', identityVerified: true } })
  },

  openCall(ctx, input) {
    allow(ctx, input.groupId, 'call.manage')
    const { callId, pays, ...call } = input
    ctx.db.put('openCalls', {
      ...call,
      ...(pays === undefined ? {} : { pays }),
      id: callId,
      status: 'open',
      applications: [],
    })
  },

  applyToCall(ctx, input) {
    const applicant = signedIn(ctx)
    const call = found(ctx.db.get('openCalls', input.callId), 'Call')
    if (call.status !== 'open') refuse('conflict', 'This call is closed')
    if (call.applications.some((application) => application.playerId === applicant)) return
    ctx.db.put('openCalls', {
      ...call,
      applications: [...call.applications, { playerId: applicant, status: 'pending', at: ctx.now }],
    })
  },

  decideApplication(ctx, input) {
    const call = found(ctx.db.get('openCalls', input.callId), 'Call')
    allow(ctx, call.groupId, 'call.manage')
    const applications = call.applications.map((application) =>
      application.playerId === input.playerId
        ? { ...application, status: input.decision }
        : application,
    )
    const accepted = applications.filter((application) => application.status === 'accepted').length
    ctx.db.put('openCalls', {
      ...call,
      applications,
      status: accepted >= call.spots ? 'filled' : call.status,
    })
    if (input.decision !== 'accepted') return
    /* Accepting is the admin's override: the applicant is confirmed in that one session. */
    const existing = ctx.db
      .rows('attendances')
      .find((row) => row.sessionId === call.sessionId && row.playerId === input.playerId)
    ctx.db.put('attendances', {
      id: existing?.id ?? input.attendanceId,
      sessionId: call.sessionId,
      playerId: input.playerId,
      answer: 'in',
      answeredAt: existing?.answer === 'in' ? existing.answeredAt : ctx.now,
      present: existing?.present ?? null,
    })
  },

  createCompetition(ctx, input) {
    if (input.groupId === undefined) signedIn(ctx)
    else allow(ctx, input.groupId, 'competition.manage')
    const teams = input.teams.map((team) => ({
      id: team.teamId,
      name: team.name,
      kit: team.kit,
      playerIds: [],
    }))
    ctx.db.put('competitions', {
      id: input.competitionId,
      name: input.name,
      ...(input.groupId === undefined ? {} : { groupId: input.groupId }),
      format: input.format,
      template: input.template,
      status: 'running',
      points: { win: 3, draw: 1, loss: 0 },
      teams,
    })
    if (input.template === 'cup') {
      advanceCup(ctx, input.competitionId)
      return
    }
    generateRoundRobin(teams.map((team) => team.id)).forEach((pairings, roundIndex) => {
      for (const pairing of pairings) {
        ctx.db.put('matches', {
          id: MatchId.parse(ctx.newId()),
          context: {
            kind: 'competition',
            competitionId: input.competitionId,
            round: roundIndex + 1,
          },
          homeTeamId: pairing.home,
          awayTeamId: pairing.away,
          status: 'scheduled',
        })
      }
    })
  },
}

/* --------------------------------- Transport -------------------------------- */

export type ApiResponse =
  | { status: 200; body: { rows: unknown[] } }
  | { status: 204 }
  | { status: 400 | 401 | 403 | 404 | 409; body: ApiError }

const statusOf: Record<ApiErrorCode, 400 | 401 | 403 | 404 | 409> = {
  invalid: 400,
  unauthenticated: 401,
  forbidden: 403,
  notFound: 404,
  conflict: 409,
}

function refusal(code: ApiErrorCode, message: string): ApiResponse {
  return { status: statusOf[code], body: { error: { code, message } } }
}

function isResource(name: string): name is ResourceName {
  return name in resources
}

function isCommand(name: string): name is CommandName {
  return name in commands
}

/**
 * Run one validated command. The cast is sound: `name` selected the schema that
 * produced `data`, and it selects the matching handler here.
 */
function run(name: CommandName, ctx: Context, data: unknown): void {
  const handler = handlers[name] as (ctx: Context, input: unknown) => void
  handler(ctx, data)
}

export type MockBackend = {
  /** `GET /api/v1/{resource}` */
  list: (resource: string) => ApiResponse
  /** `POST /api/v1/commands/{name}` */
  execute: (name: string, body: unknown, actorId: string | null) => ApiResponse
}

export function createMockBackend(options: {
  db: Db
  now: () => Date
  newId: () => string
}): MockBackend {
  const { db } = options
  return {
    list(resource) {
      if (!isResource(resource)) return refusal('notFound', `Unknown resource: ${resource}`)
      /* Read scoping by actor is NOT simulated: every row is returned. */
      const rows: Row<ResourceName>[] = db.rows(resource)
      return { status: 200, body: { rows } }
    },

    execute(name, body, actorId) {
      if (!isCommand(name)) return refusal('notFound', `Unknown command: ${name}`)
      const envelope = CommandEnvelope.safeParse(body)
      if (!envelope.success) return refusal('invalid', 'Malformed command envelope')
      const input = commands[name].input.safeParse(envelope.data.input)
      if (!input.success) {
        return refusal('invalid', input.error.issues.map((issue) => issue.message).join('; '))
      }
      const actor = actorId === null ? undefined : db.get('players', actorId)?.id
      if (actorId !== null && actor === undefined) {
        return refusal('unauthenticated', 'Unknown actor')
      }
      if (actor === undefined && !('anonymous' in commands[name])) {
        return refusal('unauthenticated', 'This action needs a signed-in player')
      }
      /* Idempotency: a command id that was already applied is acknowledged, not repeated. */
      if (db.wasProcessed(envelope.data.commandId)) return { status: 204 }
      try {
        run(
          name,
          {
            db,
            actor,
            now: Instant.parse(options.now().toISOString()),
            newId: options.newId,
          },
          input.data,
        )
      } catch (error) {
        if (error instanceof Refusal) return refusal(error.code, error.message)
        throw error
      }
      db.markProcessed(envelope.data.commandId)
      db.commit()
      return { status: 204 }
    },
  }
}
