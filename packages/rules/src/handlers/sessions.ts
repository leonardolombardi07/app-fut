import { heldCallById } from '../call-applications'
/* The handlers of this area and what only they use (C22.8 step 8), moved from `backend.ts` as they were. */
import {
  type BoardTeam,
  can,
  competitionPlayers,
  draftTeamsAfter,
  evaluateEntry,
  type GroupId,
  type Instant,
  isEmptyNextPlan,
  isPlayerCall,
  matchPlaceAt,
  maxBoardTeams,
  maxTeamDrafts,
  minutesBetween,
  namedDraft,
  OverrideId,
  type PlayerId,
  pollClosesAtOnOpen,
  ruleForStanding,
  sameBoardTeam,
  sameDraftContext,
  sameNextPlan,
  samePlace,
  sameUses,
  type Session,
  type SessionId,
  sessionPlaces,
  sessionTimesOf,
  type SessionTiming,
  sessionTimingOf,
  squadOf,
  storedUses,
  type TeamDraft,
  type TeamDraftContext,
  type TeamDraftId,
  type TeamDraftName,
  timingOfTimes,
  sameRotationRules,
} from '@repo/domain'
import { closeDuePolls } from '../poll-close'
import { type BookingTarget } from '../probes'
import { isActor, membershipsOf } from '../standing'
import {
  actingIn,
  allow,
  checkedSlug,
  checkInPlaces,
  checkPlace,
  checkUses,
  type Context,
  found,
  type Handlers,
  mayPlay,
  personActing,
  recordCourt,
  refuse,
  refuseIdThatIsAnAddress,
  refuseStandingMoney,
  refuseTakenId,
  release,
  releaseCourts,
  signedIn,
  standingOf,
  taken,
  teamAvatar,
  trustProfile,
  withAddresses,
} from './shared'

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
    if (session.status === 'cancelled')
      refuse('conflict', 'A cancelled session has no teams', { id: 'cancelled' })
    return
  }
  const competition = found(ctx.db.get('competitions', context.competitionId), 'Competition')
  if (competition.status === 'finished')
    refuse('conflict', 'This competition is over', { id: 'over', subject: 'competition' })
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
  if (ctx.db.get('teamDrafts', input.draftId))
    refuse('conflict', 'This draft id is taken', { id: 'alreadySaved' })
  if (draftsOf(ctx, context).length >= maxTeamDrafts)
    refuse('conflict', 'Too many drafts', { id: 'full' })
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

function forSession(sessionId: SessionId): BookingTarget {
  return { sessions: [sessionId] }
}

/** The handlers of this area, spread into `handlers` in `backend.ts`. */
export const sessionsHandlers = {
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
    if (session.status !== 'scheduled')
      refuse('conflict', 'Only a scheduled session can change', {
        id: 'started',
        subject: 'session',
      })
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
    if (session.status === 'cancelled')
      refuse('conflict', 'A cancelled session cannot change', { id: 'cancelled' })
    const now = sessionTimingOf(session)
    if (
      now.startsAt !== input.before.startsAt ||
      now.durationMinutes !== input.before.durationMinutes
    ) {
      refuse('conflict', 'Someone changed when this day is', { id: 'changed', subject: 'session' })
    }
    ctx.db.put('sessions', withTiming(session, input.after))
  },
  /* The previous release's four times: compared as that release saw the row, stored as the pair. */
  setSessionTimes(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    if (session.status === 'cancelled')
      refuse('conflict', 'A cancelled session cannot change', { id: 'cancelled' })
    const { before, after } = input
    const now = sessionTimesOf(session)
    if (
      now.startsAt !== before.startsAt ||
      now.endsAt !== before.endsAt ||
      now.startedAt !== before.startedAt ||
      now.endedAt !== before.endedAt
    ) {
      refuse('conflict', 'Someone changed these times', { id: 'changed', subject: 'session' })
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
    if (session.status === 'cancelled')
      refuse('conflict', 'A cancelled session cannot change', { id: 'cancelled' })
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
      refuse('conflict', 'A cancelled session cannot change', { id: 'cancelled' })
    }
    const slug = input.slug === null ? null : checkedSlug(ctx, input.slug, session.id)
    ctx.db.put('sessions', withAddresses(session, slug))
  },
  setSessionDescription(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    if (session.status === 'cancelled')
      refuse('conflict', 'A cancelled session cannot change', { id: 'cancelled' })
    const next: typeof session = { ...session }
    if (input.description === null) delete next.description
    else next.description = input.description
    ctx.db.put('sessions', next)
  },
  setSessionRules(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    if (session.status === 'cancelled')
      refuse('conflict', 'A cancelled session cannot change', { id: 'cancelled' })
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
  setSessionTeamSize(ctx, input) {
    const session = playable(ctx, input.sessionId)
    if (session.playersPerTeam !== input.before) changedSetting()
    ctx.db.put('sessions', { ...session, playersPerTeam: input.after })
  },
  setSessionMatchLength(ctx, input) {
    const session = playable(ctx, input.sessionId)
    if (session.matchMinutes !== input.before) changedSetting()
    ctx.db.put('sessions', { ...session, matchMinutes: input.after })
  },
  setSessionCapacity(ctx, input) {
    const session = playable(ctx, input.sessionId)
    if ((session.capacity ?? null) !== input.before) changedSetting()
    const next: Session = { ...session }
    if (input.after === null) delete next.capacity
    else next.capacity = input.after
    ctx.db.put('sessions', next)
  },
  setSessionRotation(ctx, input) {
    const session = playable(ctx, input.sessionId)
    const now = session.rotation ?? null
    const same =
      now === null || input.before === null
        ? now === input.before
        : sameRotationRules(now, input.before)
    if (!same) changedSetting()
    const next: Session = { ...session }
    if (input.after === null) delete next.rotation
    else next.rotation = input.after
    ctx.db.put('sessions', next)
  },
  setSessionPlaces(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    if (session.status === 'cancelled')
      refuse('conflict', 'A cancelled session cannot change', { id: 'cancelled' })
    const now = sessionPlaces(session)
    const { before, after } = input
    if (
      !samePlace(matchPlaceAt(session.venueId, session.courtId), before.main) ||
      !sameUses(storedUses(now), storedUses({ main: before.main, uses: before.uses }))
    ) {
      refuse('conflict', 'Someone changed these places', { id: 'changed', subject: 'session' })
    }
    const moved = !samePlace(before.main, after.main)
    if (moved && session.status !== 'scheduled') {
      refuse('conflict', 'The default place changes only before the day', {
        id: 'started',
        subject: 'session',
      })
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
    if (session.status === 'cancelled')
      refuse('conflict', 'A cancelled session has no goals', { id: 'cancelled' })
    if (ctx.db.get('tallies', input.tallyId))
      refuse('conflict', 'This tally id is taken', { id: 'alreadySaved' })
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
      refuse('conflict', 'Only a scheduled session can be cancelled', {
        id: 'started',
        subject: 'session',
      })
    ctx.db.put('sessions', { ...session, status: 'cancelled' })
    releaseCourts(ctx, personActing(ctx), forSession(session.id))
  },
  /* Back on the schedule with its answers; the courts given back on cancelling are not taken again. */
  reinstateSession(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    if (session.status === 'scheduled') return
    if (session.status !== 'cancelled')
      refuse('conflict', 'Only a cancelled session is reinstated', {
        id: 'changed',
        subject: 'session',
      })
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
      refuse('conflict', 'This session no longer takes answers', {
        id: 'closed',
        subject: 'session',
      })
    }
    const standing = standingOf(ctx, group.id, input.playerId)
    const existing = ctx.db
      .rows('attendances')
      .find((row) => row.sessionId === session.id && row.playerId === input.playerId)
    /*
     * Someone from outside, booked onto this day through a call, is its visitor,
     * not a member: they (or an organizer for them) may only give the place up
     * (C30.16). Coming back takes the call again.
     */
    const givesUpBooking = existing?.booked !== undefined && input.answer === 'out'
    if (standing === 'outsider' && !givesUpBooking)
      refuse('forbidden', 'Not a member of this group')

    const actsForSelf = isActor(ctx.db, ctx.actor, input.playerId)
    /*
     * Mock only: a request with no actor may answer for any unclaimed guest. The
     * real API binds a guest to the browser that joined (architecture.md 10).
     */
    const linkGuest = ctx.actor === undefined && !taken(player)
    if (!actsForSelf && !linkGuest && !manages) refuse('forbidden', 'Not your answer to give')

    if (existing?.answer === input.answer) return
    /* Their own row keeps its id; a first answer may not take another row's. */
    if (existing === undefined) refuseTakenId(ctx, 'attendances', input.attendanceId)
    /* "Out" from a booked place gives the booking up, and the call's spot opens again. */
    const booking =
      existing?.booked === undefined ? undefined : heldCallById(ctx.db, existing.booked)
    if (input.answer === 'out' && booking !== undefined && isPlayerCall(booking)) {
      /* As cancelling the booking on the call: a started day no longer gives a place back. */
      if (session.status !== 'scheduled')
        refuse('conflict', 'This session already started', { id: 'started', subject: 'session' })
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
    if (session.status !== 'scheduled')
      refuse('conflict', 'This session cannot start', { id: 'changed', subject: 'session' })
    /* When the day is stays the organizers' word: a tap may come late (architecture.md 18). */
    ctx.db.put('sessions', { ...session, status: 'live' })
  },
  finishSession(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'board.operate')
    if (session.status === 'cancelled')
      refuse('conflict', 'A cancelled session cannot finish', { id: 'cancelled' })
    const playing = ctx.db
      .rows('matches')
      .some(
        (match) =>
          match.status === 'live' &&
          match.context.kind === 'session' &&
          match.context.sessionId === session.id,
      )
    if (playing) refuse('conflict', 'End the match before the session', { id: 'matchOpen' })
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
        /* No array: a new poll keeps its ballots as rows (row shape 16, C30.11). */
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
    if (session.status !== 'finished')
      refuse('conflict', 'Only a finished session reopens', { id: 'changed', subject: 'session' })
    ctx.db.put('sessions', { ...session, status: 'live' })
  },
  changeTeams(ctx, input) {
    /* Pictures are checked first: a team's picture is one of its group's files. */
    const sessionRow = ctx.db.get('sessions', input.sessionId)
    if (sessionRow) for (const change of input.changes) teamAvatar(ctx, sessionRow.groupId, change)

    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'board.operate')
    if (session.status === 'cancelled')
      refuse('conflict', 'A cancelled session has no teams', { id: 'cancelled' })

    const after = new Map(
      ctx.db
        .rows('teams')
        .filter((team) => team.sessionId === session.id)
        .map((team) => [team.id, team]),
    )
    const joining: PlayerId[] = []
    for (const change of input.changes) {
      const row = ctx.db.get('teams', change.teamId)
      if (row && row.sessionId !== session.id)
        refuse('conflict', 'A team of another session', { id: 'changed', subject: 'team' })
      if (!sameBoardTeam(row ?? null, change.before)) {
        refuse('conflict', 'Someone changed this team', { id: 'changed', subject: 'team' })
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
    if (twice) refuse('conflict', 'This team is already on the board', { id: 'already' })
    if (after.size > maxBoardTeams) refuse('conflict', 'Too many teams', { id: 'full' })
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
      refuse('conflict', 'This session has no next match', { id: 'changed', subject: 'session' })
    }
    if (!sameNextPlan(ctx.db.get('nextMatches', session.id) ?? null, input.before)) {
      refuse('conflict', 'Someone changed the next match', { id: 'changed', subject: 'match' })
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
    if (teams === undefined) refuse('conflict', 'Someone changed this draft', { id: 'changed' })
    if (teams.length > maxBoardTeams) refuse('conflict', 'Too many teams', { id: 'full' })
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
    if (draftsOf(ctx, draft.context).length >= maxTeamDrafts)
      refuse('conflict', 'Too many drafts', { id: 'full' })
    ctx.db.unmarkDeleted('teamDraft', draft.id)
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
    if (ctx.db.deletion('venue', session.venueId))
      refuse('conflict', 'Its venue was deleted', { id: 'gone', subject: 'venue' })
    ctx.db.unmarkDeleted('session', session.id)
  },
} satisfies Handlers

/** A day whose rules of play may change: any but one called off, by its organizers. */
function playable(ctx: Context, sessionId: SessionId): Session {
  const session = found(ctx.db.get('sessions', sessionId), 'Session')
  allow(ctx, session.groupId, 'session.manage')
  if (session.status === 'cancelled')
    refuse('conflict', 'A cancelled session cannot change', { id: 'cancelled' })
  return session
}

/** Compare-and-set lost: someone else set it since it was read. */
function changedSetting(): never {
  return refuse('conflict', 'Someone changed this setting', { id: 'changed', subject: 'session' })
}
