import { applicantOf, heldCallById, sameApplicant, storeCall } from '../call-applications'
/* The handlers of this area and what only they use (C22.8 step 8), moved from `backend.ts` as they were. */
import {
  agreedPrice,
  type AttendanceId,
  availabilityDays,
  availabilityOpen,
  can,
  type Centavos,
  type Competition,
  type CompetitionId,
  type CompetitionTeam,
  competitionTeamsProblem,
  DayPeriod,
  emptyLineup,
  evaluateEntry,
  freePaletteEntry,
  type GroupId,
  Instant,
  isMinorOn,
  isPlayerCall,
  mayAddTeams,
  type MembershipId,
  type OpenCall,
  outsiderProfile,
  paletteColours,
  Person,
  PersonId,
  Player,
  type PlayerCall,
  PlayerId,
  renamedValue,
  ruleForStanding,
  spotsLeft,
  storedBilling,
  takesPrice,
  type TeamApplication,
  type TeamId,
  teamRoster,
} from '@repo/domain'
import { ownPlayerIn, personOf, playerIdFor } from '../person-player'
import {
  allow,
  type Context,
  factsOf,
  found,
  type Handlers,
  joinState,
  personActing,
  playerForPerson,
  refuse,
  refuseTakenId,
  release,
  standingOf,
  trustProfile,
} from './shared'

/** A championship the group runs, which its calls may point at. */
function groupCompetition(ctx: Context, competitionId: CompetitionId, groupId: GroupId) {
  const competition = found(ctx.db.get('competitions', competitionId), 'Competition')
  if (competition.groupId !== groupId) refuse('invalid', 'Not a championship of this group')
  if (competition.status === 'finished')
    refuse('conflict', 'This competition is over', { id: 'over', subject: 'competition' })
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
  if (problem === 'closed')
    refuse('conflict', 'Registration is closed', { id: 'closed', subject: 'competition' })
  if (problem !== undefined) refuse('invalid', problem)
  return teams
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
      if (!team)
        refuse('conflict', 'This team left the championship', { id: 'gone', subject: 'team' })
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
    refuse('conflict', 'No team can join this competition now', {
      id: 'closed',
      subject: 'competition',
    })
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

/** A price only a call that hires takes, and only when it differs from the offer. */
function askedPrice(call: OpenCall, asks: Centavos | undefined): Centavos | undefined {
  if (asks === undefined) return undefined
  if (call.kind !== 'session' || !takesPrice(call)) refuse('invalid', 'This call takes no price')
  return asks === call.pays ? undefined : asks
}

/** The handlers of this area, spread into `handlers` in `backend.ts`. */
export const callsHandlers = {
  openCall(ctx, input) {
    allow(ctx, input.groupId, 'call.manage')
    if (ctx.db.get('openCalls', input.callId))
      refuse('conflict', 'This call id is taken', { id: 'alreadySaved' })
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
        if (session.status !== 'scheduled')
          refuse('conflict', 'This session is not ahead', { id: 'started', subject: 'session' })
        storeCall(ctx.db, {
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
        storeCall(ctx.db, {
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
          refuse('conflict', 'No team can join this competition now', {
            id: 'closed',
            subject: 'competition',
          })
        }
        storeCall(ctx.db, {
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
    const call = found(heldCallById(ctx.db, input.callId), 'Call')
    allow(ctx, call.groupId, 'call.manage')
    storeCall(ctx.db, { ...call, status: 'closed' })
  },
  applyToCall(ctx, input) {
    const applicant = personActing(ctx)
    const call = found(heldCallById(ctx.db, input.callId), 'Call')
    if (call.status !== 'open')
      refuse('conflict', 'This call is closed', { id: 'closed', subject: 'call' })
    const earlier = call.applications.find((application) =>
      sameApplicant(ctx.db, application.playerId, applicant),
    )
    /* Someone who took their request back may ask again; any other answer stands. */
    if (earlier !== undefined && earlier.status !== 'withdrawn') return
    if (!callDecision(ctx, call, applicant).allowed) {
      refuse('forbidden', 'The call entry policy is not met')
    }
    if (call.kind === 'competitionEntry') {
      if (input.teamName === undefined) refuse('invalid', 'A team needs a name')
      if (input.asks !== undefined) refuse('invalid', 'This call takes no price')
      storeCall(ctx.db, {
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
    storeCall(ctx.db, {
      ...call,
      applications: [
        ...call.applications.filter((row) => !sameApplicant(ctx.db, row.playerId, applicant)),
        application,
      ],
    })
  },
  decideApplication(ctx, input) {
    const call = found(heldCallById(ctx.db, input.callId), 'Call')
    const actor = allow(ctx, call.groupId, 'call.manage')
    const asked = renamedValue(input.applicantId, input.playerId)
    const application = found(
      call.applications.find((row) => sameApplicant(ctx.db, row.playerId, asked)),
      'Application',
    )
    /* From here on, the applicant as the call holds them. */
    const applicant = application.playerId
    if (application.status === input.decision) return
    if (application.status !== 'pending')
      refuse('conflict', 'This application was answered', { id: 'alreadyDone' })
    /* The organizer approves the price they saw: a request made again at another price is refused. */
    if (input.decision === 'accepted' && input.price !== undefined && call.kind === 'session') {
      const asked = call.applications.find((row) => row.playerId === applicant)
      if (asked && agreedPrice(call, asked) !== input.price) {
        refuse('conflict', 'The price changed since you saw it', { id: 'changed', subject: 'call' })
      }
    }
    if (input.decision === 'accepted') {
      if (spotsLeft(call) === 0)
        refuse('conflict', 'This call is full', { id: 'full', subject: 'call' })
      /* Accepting is the admin's override: no policy check and no override logged. */
      if (call.kind === 'competitionEntry') {
        const team = call.applications.find((row) => row.playerId === applicant)
        if (team) admitTeam(ctx, call, team, input, actor)
      } else {
        admitPlayer(ctx, call, applicant, input, actor)
      }
    }
    storeCall(ctx.db, answered(call, applicant, input.decision))
  },
  inviteToCall(ctx, input) {
    const call = found(heldCallById(ctx.db, input.callId), 'Call')
    const actor = allow(ctx, call.groupId, 'call.manage')
    if (!isPlayerCall(call)) refuse('invalid', 'A call for teams takes no invitations')
    if (call.status !== 'open')
      refuse('conflict', 'This call is closed', { id: 'closed', subject: 'call' })
    /*
     * A call is answered by a person: the Person asked, or, as older builds
     * name them, a Player's Person (the Player itself if nobody is behind it).
     */
    const invitee =
      input.personId === undefined
        ? found(ctx.db.get('players', renamedValue(undefined, input.playerId)), 'Player')
        : found(personOf(ctx.db, input.personId), 'Person')
    if (isMinorOn(invitee, ctx.now)) refuse('forbidden', 'Minors are never matched across groups')
    const asked = applicantOf(ctx.db, invitee.id)
    /* Being found is opt-in: only someone who said they are free can be asked. */
    const posted = ctx.db
      .rows('availabilities')
      .some((row) => sameApplicant(ctx.db, row.personId, asked) && availabilityOpen(row, ctx.now))
    if (!posted) refuse('forbidden', 'Only players who said they are free can be invited')
    if (call.applications.some((row) => sameApplicant(ctx.db, row.playerId, asked))) return
    storeCall(ctx.db, {
      ...call,
      applications: [
        ...call.applications,
        { playerId: PlayerId.parse(asked), status: 'invited', at: ctx.now, invitedBy: actor },
      ],
    })
  },
  answerInvitation(ctx, input) {
    const actor = personActing(ctx)
    const call = found(heldCallById(ctx.db, input.callId), 'Call')
    if (!isPlayerCall(call)) refuse('invalid', 'A call for teams takes no invitations')
    const application = call.applications.find((row) => sameApplicant(ctx.db, row.playerId, actor))
    if (application?.status !== 'invited')
      refuse('conflict', 'No invitation to answer', { id: 'gone', subject: 'invitation' })
    const asks = input.accept ? askedPrice(call, input.asks) : undefined
    if (asks !== undefined) {
      /* Yes at another price: nothing is booked, and the group answers the counter-offer. */
      storeCall(ctx.db, {
        ...call,
        applications: call.applications.map((row) =>
          row.playerId === application.playerId
            ? { ...row, status: 'pending' as const, at: ctx.now, asks }
            : row,
        ),
      })
      return
    }
    if (input.accept) {
      if (call.status !== 'open' || spotsLeft(call) === 0)
        refuse('conflict', 'This call is full', { id: 'full', subject: 'call' })
      admitPlayer(ctx, call, actor, input, application.invitedBy ?? actor)
    }
    storeCall(ctx.db, answered(call, application.playerId, input.accept ? 'accepted' : 'declined'))
  },
  withdrawApplication(ctx, input) {
    const actor = personActing(ctx)
    const call = found(heldCallById(ctx.db, input.callId), 'Call')
    if (!isPlayerCall(call)) refuse('invalid', 'A team leaves on the championship screen')
    const asked = renamedValue(input.applicantId, input.playerId)
    const application = found(
      call.applications.find((row) => sameApplicant(ctx.db, row.playerId, asked)),
      'Application',
    )
    if (application.status === 'withdrawn') return
    const self = sameApplicant(ctx.db, actor, application.playerId)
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
        refuse('conflict', 'This answer was declined', { id: 'alreadyDone' })
        break
      case 'accepted': {
        if (call.kind !== 'session') refuse('invalid', 'A roster changes on its own screen')
        if (!self && !manages) refuse('forbidden', 'Not yours to cancel')
        const session = found(ctx.db.get('sessions', call.sessionId), 'Session')
        if (session.status !== 'scheduled')
          refuse('conflict', 'This session already started', { id: 'started', subject: 'session' })
        break
      }
    }
    release(ctx, call, application.playerId)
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
    const actor = PersonId.parse(personActing(ctx))
    const player = personOf(ctx.db, actor) ?? found(ctx.db.get('players', actor), 'Player')
    if (isMinorOn(player, ctx.now)) refuse('forbidden', 'Minors are never shown to the network')
    if (ctx.db.get('availabilities', input.availabilityId)) {
      refuse('conflict', 'This post id is taken', { id: 'alreadySaved' })
    }
    /* One post per person: a new one replaces the last. */
    for (const row of ctx.db.rows('availabilities')) {
      if (row.personId === actor && row.status === 'open') {
        ctx.db.put('availabilities', { ...row, status: 'withdrawn' })
      }
    }
    ctx.db.put('availabilities', {
      id: input.availabilityId,
      personId: actor,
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
    const actor = PersonId.parse(personActing(ctx))
    const row = found(ctx.db.get('availabilities', input.availabilityId), 'Post')
    if (row.personId !== actor) refuse('forbidden', 'Not your post')
    ctx.db.put('availabilities', { ...row, status: 'withdrawn' })
  },
} satisfies Handlers
