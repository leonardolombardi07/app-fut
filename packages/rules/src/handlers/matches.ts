/* The handlers of this area and what only they use (C22.8 step 8), moved from `backend.ts` as they were. */
import {
  askedReinforcements,
  can,
  claimPermissions,
  claimsOf,
  claimWitnesses,
  type CommandData,
  type Competition,
  competitionTeamOrdinal,
  datedAtStart,
  dayVenueIds,
  type DayToStart,
  deciderOf,
  extraTimeOf,
  gameReadiness,
  type GroupId,
  type Instant,
  isPlayEvent,
  keeperHistoryOf,
  keepersOf,
  type Lineup,
  type Match,
  matchEdits,
  type MatchEvent,
  type MatchEventId,
  type MatchId,
  matchTimesOf,
  mayClaim,
  mayResetGame,
  outfieldCount,
  placeOfMatch,
  planOf,
  type PlayerId,
  reinforcementsOf,
  resetTargets,
  samePlace,
  seatSharedKeepers,
  type Row,
  type Session,
  sessionMatchOf,
  sessionMatchStarted,
  sessionPlaces,
  sharedPlayers,
  shootoutState,
  type ShootoutStyle,
  type Side,
  sideAtKickOff,
  sideNow,
  sideOf,
  sideStart,
  squadOf,
  startersOf,
  type TeamId,
  teamRoster,
  teamsAfterMix,
  type TeamSheet,
} from '@repo/domain'
import {
  actingIn,
  allow,
  allowMatch,
  checkInPlaces,
  competitionMatches,
  type Context,
  eventBase,
  found,
  type Handlers,
  mayPlay,
  mayPlayFor,
  personActing,
  planFits,
  played,
  playedIn,
  refuse,
  refuseTakenId,
  signedIn,
  standingOf,
} from './shared'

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

/**
 * A line of play (a goal, a card, a moment, extra time, a shoot-out) goes on a
 * match that started: on one ahead it would wait unseen and greet its kick-off
 * as a score. A result entered afterwards starts the game first.
 */
function startedOnly(match: Match): void {
  if (match.status === 'scheduled') {
    refuse('conflict', 'This match has not started: start it, or record its result', {
      id: 'notYet',
      subject: 'match',
    })
  }
}

function inMatch(match: Pick<Match, 'homeTeamId' | 'awayTeamId'>, teamId: TeamId): void {
  if (teamId !== match.homeTeamId && teamId !== match.awayTeamId) {
    refuse('invalid', 'Not a team of this match')
  }
}

export function matchLog(ctx: Context, matchId: MatchId): MatchEvent[] {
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
      refuse('conflict', 'This event id is taken', { id: 'alreadySaved' })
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

/** Validate and build a session match. The sides are copied into it. */
function newSessionMatch(
  ctx: Context,
  session: Session,
  input: CommandData<'startSessionMatch'>,
): Omit<Match, 'status'> {
  if (ctx.db.get('matches', input.matchId))
    refuse('conflict', 'This match id is taken', { id: 'alreadySaved' })
  if (session.status === 'cancelled')
    refuse('conflict', 'A cancelled session has no matches', { id: 'cancelled' })
  const { home, away } = input
  if (home.id === away.id) refuse('invalid', 'A team cannot play itself')
  if (sharedPlayers(home.lineup, away.lineup).length > 0) {
    refuse('invalid', 'A player cannot be on both sides')
  }
  for (const team of [home, away]) {
    const row = ctx.db.get('teams', team.id)
    if (row && row.sessionId !== session.id)
      refuse('conflict', 'A team of another session', { id: 'changed', subject: 'team' })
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
  const game = sessionMatchOf(input, {
    session,
    teams: ctx.db.rows('teams').filter((row) => row.sessionId === session.id),
    venues: dayVenues(ctx, session),
  })
  /* The device stamped another size (it had not seen a court of the day): never two sizes for one game. */
  const size = game.context.kind === 'session' ? game.context.playersPerTeam : undefined
  if (input.playersPerTeam !== undefined && input.playersPerTeam !== size) {
    refuse('conflict', 'The courts of this day changed: reload', {
      id: 'changed',
      subject: 'session',
    })
  }
  return game
}

/** The venues of a day's places, those still there (`dayVenueIds`). */
function dayVenues(ctx: Context, session: Session): Row<'venues'>[] {
  return dayVenueIds(session).flatMap((id) => ctx.db.get('venues', id) ?? [])
}

/** The rows of a day that a start reads (`sessionMatchStarted`). */
function dayToStart(ctx: Context, session: Session): DayToStart {
  return {
    venues: dayVenues(ctx, session),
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
  for (const team of teamsAfterMix(board, home, away, session.id, session.keepers)) {
    ctx.db.put('teams', team)
  }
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
  if (running)
    refuse('conflict', 'A match is already being played', { id: 'already', subject: 'match' })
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
    refuse('conflict', 'Not a claim of this match', { id: 'gone' })
  const events = ctx.db.rows('matchEvents').filter((event) => event.matchId === match.id)
  const state = claimsOf(events).find((row) => row.event.id === claim.id)?.state
  if (state !== 'pending')
    refuse('conflict', 'This claim was already settled', { id: 'alreadyDone', subject: 'claim' })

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

/**
 * Both teams as they are when the game starts, with the reforcos asked for
 * it and the championship's shared goalkeepers, one in each goal: what it
 * will always say about who played.
 */
function sidesOf(ctx: Context, competition: Competition, match: Match) {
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
    return sideAtKickOff(team, asked)
  }
  const keepers = keepersOf(competition)
  const seated = seatSharedKeepers({
    home: side(match.homeTeamId, 'home'),
    away: side(match.awayTeamId, 'away'),
    keepers,
    played:
      keepers.length === 0
        ? []
        : keeperHistoryOf(
            competitionMatches(ctx, competition.id),
            (id) => matchLog(ctx, id),
            match.id,
          ),
    named: match.context.kind === 'competition' ? match.context.keepers : undefined,
    ownKeeper: (id) => ctx.db.get('players', id)?.position === 'goalkeeper',
  })
  return {
    home: sideOf(seated.home, competitionTeamOrdinal(competition, match.homeTeamId)),
    away: sideOf(seated.away, competitionTeamOrdinal(competition, match.awayTeamId)),
  }
}

/** The handlers of this area, spread into `handlers` in `backend.ts`. */
export const matchesHandlers = {
  startSessionMatch(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    allow(ctx, session.groupId, 'board.operate')
    if (session.status === 'finished')
      refuse('conflict', 'This session is over', { id: 'over', subject: 'session' })
    newSessionMatch(ctx, session, input)
    const running = ctx.db
      .rows('matches')
      .some(
        (row) =>
          row.status === 'live' &&
          row.context.kind === 'session' &&
          row.context.sessionId === session.id,
      )
    if (running)
      refuse('conflict', 'A match is already being played', { id: 'already', subject: 'match' })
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
    const goals = input.goals
    /* Everything is checked before the first write, so a refusal leaves no half match. */
    const ids = new Set<MatchEventId>()
    const scorers: PlayerId[] = []
    for (const goal of goals) {
      if (goal.teamId !== match.homeTeamId && goal.teamId !== match.awayTeamId) {
        refuse('invalid', 'A goal for a team that did not play')
      }
      if (ids.has(goal.eventId) || ctx.db.get('matchEvents', goal.eventId)) {
        refuse('conflict', 'This event id is taken', { id: 'alreadySaved' })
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
        refuse('conflict', 'This event id is taken', { id: 'alreadySaved' })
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
        refuse('conflict', 'This game cannot be restored', { id: 'notNow' })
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
        if (session.status === 'finished')
          refuse('conflict', 'This session is over', { id: 'over', subject: 'session' })
      }
    }
    ctx.db.put('matches', { ...match, status })
  },
  reopenMatch(ctx, input) {
    const match = found(ctx.db.get('matches', input.matchId), 'Match')
    allowMatch(ctx, match)
    if (match.context.kind !== 'session')
      refuse('conflict', 'Only a session match reopens', { id: 'notNow' })
    if (match.status === 'live') return
    if (match.status !== 'finished' || match.startedAt === undefined) {
      refuse('conflict', 'Only a match that was played live reopens', { id: 'notNow' })
    }
    const session = found(ctx.db.get('sessions', match.context.sessionId), 'Session')
    if (session.status !== 'live')
      refuse('conflict', 'This session is not being played', { id: 'changed', subject: 'session' })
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
        refuse('conflict', 'This game cannot be discarded', { id: 'notNow' })
      }
    }
    ctx.db.put('matches', { ...match, status: 'discarded' })
  },
  resetGame(ctx, input) {
    const match = found(ctx.db.get('matches', input.matchId), 'Match')
    const recordedBy = allowMatch(ctx, match)
    if (match.context.kind !== 'competition')
      refuse('conflict', 'Only a championship game resets', { id: 'notNow' })
    const log = matchLog(ctx, match.id)
    if (!mayResetGame(match, log)) refuse('conflict', 'This game cannot be reset', { id: 'notNow' })
    /* Exactly the lines standing now: a line logged meanwhile would survive the reset. */
    const standing = new Set(resetTargets(log).map((event) => event.id))
    const named = new Set(input.voids.map((row) => row.targetId))
    if (
      named.size !== input.voids.length ||
      named.size !== standing.size ||
      [...named].some((id) => !standing.has(id))
    ) {
      refuse('conflict', 'Someone logged in this game meanwhile', {
        id: 'changed',
        subject: 'match',
      })
    }
    const ids = new Set(input.voids.map((row) => row.eventId))
    if (ids.size !== input.voids.length || [...ids].some((id) => ctx.db.get('matchEvents', id))) {
      refuse('conflict', 'This event id is taken', { id: 'alreadySaved' })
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
    if (match.status === 'discarded')
      refuse('conflict', 'This match was discarded', { id: 'gone', subject: 'match' })
    const sides = match.context.sides
    if (!sides) refuse('conflict', 'This match has no sides yet', { id: 'notNow' })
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
    if (match.status === 'discarded')
      refuse('conflict', 'This match was discarded', { id: 'gone', subject: 'match' })
    const now = matchTimesOf(match)
    const { before, after } = input
    if (
      now.scheduledAt !== before.scheduledAt ||
      now.scheduledEndAt !== before.scheduledEndAt ||
      now.startedAt !== before.startedAt ||
      now.endedAt !== before.endedAt
    ) {
      refuse('conflict', 'Someone changed these times', { id: 'changed', subject: 'match' })
    }
    if (match.context.kind === 'competition' && after.scheduledAt !== now.scheduledAt) {
      refuse('conflict', 'A championship game moves by its plan', { id: 'notNow' })
    }
    if (after.startedAt !== now.startedAt && match.status === 'scheduled') {
      refuse('conflict', 'A match that has not started has no real start', {
        id: 'notYet',
        subject: 'match',
      })
    }
    if (after.endedAt !== null && match.status !== 'finished') {
      refuse('conflict', 'A match still being played has no end', { id: 'notNow' })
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
    if (match.status === 'discarded')
      refuse('conflict', 'This match was discarded', { id: 'gone', subject: 'match' })
    const { context } = match
    if (context.kind !== 'session')
      refuse('invalid', 'A championship game changes sides by its plan')
    if (match.homeTeamId !== input.homeTeamId)
      refuse('conflict', 'Someone changed the sides', { id: 'changed', subject: 'match' })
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
    if (match.status === 'discarded')
      refuse('conflict', 'This match was discarded', { id: 'gone', subject: 'match' })
    if (match.status === 'finished')
      refuse('conflict', 'This match is over', { id: 'over', subject: 'match' })
    const { context } = match
    if (context.kind !== 'session') refuse('invalid', 'A championship game has no goal limit')
    if ((context.goalLimit ?? null) !== input.before)
      refuse('conflict', 'Someone changed it', { id: 'changed', subject: 'match' })
    const next = { ...context }
    if (input.after === null) delete next.goalLimit
    else next.goalLimit = input.after
    ctx.db.put('matches', { ...match, context: next })
  },
  setMatchPlace(ctx, input) {
    const match = found(ctx.db.get('matches', input.matchId), 'Match')
    allowMatch(ctx, match)
    if (match.status === 'discarded')
      refuse('conflict', 'This match was discarded', { id: 'gone', subject: 'match' })
    const { context } = match
    if (context.kind !== 'session') refuse('invalid', 'A championship game moves by its plan')
    const session = found(ctx.db.get('sessions', context.sessionId), 'Session')
    /* A pelada's game is placed by its day: no venue is looked up ([q]). */
    const now = placeOfMatch(match, session, [])
    if (!samePlace(now, input.before))
      refuse('conflict', 'Someone moved this match', { id: 'changed', subject: 'match' })
    checkInPlaces(ctx, sessionPlaces(session), input.after)
    ctx.db.put('matches', { ...match, context: { ...context, place: input.after } })
  },
  correctLineups(ctx, input) {
    const match = found(ctx.db.get('matches', input.matchId), 'Match')
    const recordedBy = allowMatch(ctx, match)
    if (match.status === 'discarded')
      refuse('conflict', 'This match was discarded', { id: 'gone', subject: 'match' })
    if (!match.context.sides)
      refuse('conflict', 'This game has no lineups until it starts', {
        id: 'notYet',
        subject: 'match',
      })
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
        refuse('conflict', 'This event id is taken', { id: 'alreadySaved' })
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
    if (!match.context.sides)
      refuse('conflict', 'This game has no lineups until it starts', {
        id: 'notYet',
        subject: 'match',
      })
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
    if (match.status === 'finished')
      refuse('conflict', 'This match has finished', { id: 'over', subject: 'match' })
    if (match.status === 'discarded')
      refuse('conflict', 'This match was discarded', { id: 'gone', subject: 'match' })
    if (match.context.kind === 'competition') {
      const competition = found(
        ctx.db.get('competitions', match.context.competitionId),
        'Competition',
      )
      /* Its two teams first: the people a game credits are theirs (`namedInGame`). */
      if (!gameReadiness(competition, match).ready) {
        refuse('conflict', 'Both teams of this game need people before it starts', {
          id: 'needsPlayers',
        })
      }
      /*
       * A game started with no date, or postponed, takes its start as its date, so lists and
       * the schedule show it on the day it was played. The championship's dates are not
       * checked: they bound planning, and a start is a fact that is never refused.
       */
      const context = { ...match.context, sides: sidesOf(ctx, competition, match) }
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
      refuse('conflict', 'This match has not started: start it, or record its result', {
        id: 'notYet',
        subject: 'match',
      })
    }
    /* An end sent from a device that was offline must not bring back a game thrown away meanwhile. */
    if (match.status === 'discarded')
      refuse('conflict', 'This match was discarded', { id: 'gone', subject: 'match' })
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
      refuse('conflict', 'Not play of this match', { id: 'gone' })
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
      refuse('conflict', 'Only a line of play of this match can be amended', { id: 'gone' })
    }
    if (ctx.db.get('matchEvents', input.replacementId))
      refuse('conflict', 'This event id is taken', { id: 'alreadySaved' })
    const replaced = ctx.db
      .rows('matchEvents')
      .some((event) => event.type === 'void' && event.targetId === original.id)
    /* Two edits of one line must not become two lines. */
    if (replaced) refuse('conflict', 'This line was already changed', { id: 'alreadyDone' })
    /* A goal someone claimed stays a goal: turning it into something else would orphan the claim. */
    const claimed = ctx.db
      .rows('matchEvents')
      .some((event) => event.type === 'claim' && event.targetId === original.id)
    if (claimed && content.type !== 'goal')
      refuse('conflict', 'This goal has a claim on it', { id: 'already', subject: 'claim' })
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
      refuse('conflict', 'Not a goal of this match', { id: 'gone' })
    if (goal.scorerId !== undefined)
      refuse('conflict', 'This goal already has a scorer', { id: 'alreadyDone' })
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
    if (open)
      refuse('conflict', 'This goal is already claimed', { id: 'already', subject: 'claim' })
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
  recordPeriod(ctx, input) {
    const { match, base } = eventBase(ctx, input)
    startedOnly(match)
    if (extraTimeOf(matchLog(ctx, match.id)) !== undefined) {
      refuse('conflict', 'Extra time already began', { id: 'alreadyDone' })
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
    if (match.status !== 'live')
      refuse('conflict', 'Only a match being played has a running clock', { id: 'notNow' })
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
      refuse('conflict', 'Not the shoot-out being played', { id: 'changed', subject: 'match' })
    }
    if (shootout.winner !== undefined)
      refuse('conflict', 'This shoot-out is decided', { id: 'alreadyDone' })
    if (shootout.kicks.some((kick) => kick.order === input.order)) {
      refuse('conflict', 'This kick was already taken', { id: 'alreadyDone' })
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
      refuse('conflict', 'Only a kick of this match can be amended', { id: 'gone' })
    }
    if (ctx.db.get('matchEvents', input.replacementId))
      refuse('conflict', 'This event id is taken', { id: 'alreadySaved' })
    const replaced = matchLog(ctx, match.id).some(
      (event) => event.type === 'void' && event.targetId === original.id,
    )
    /* Two edits of one kick must not become two kicks. */
    if (replaced) refuse('conflict', 'This kick was already changed', { id: 'alreadyDone' })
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
} satisfies Handlers
