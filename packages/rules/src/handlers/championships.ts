/* The handlers of this area and what only they use (C22.8 step 8), moved from `backend.ts` as they were. */
import {
  abandonmentOf,
  type AwardBallotRefusal,
  awardBallotRefusal,
  awardVote,
  awardVoting,
  calendarDay,
  Centavos,
  championshipOf,
  type Competition,
  CompetitionDates,
  type CompetitionId,
  competitionPlaces,
  competitionPlayers,
  keepersOf,
  keepersOnTeams,
  registrationOpen,
  sameKeepers,
  competitionPlayStarted,
  type CompetitionTeam,
  competitionTeamsProblem,
  datesFrom,
  datesOf,
  defaultSettings,
  emptyLineup,
  formatTeamSize,
  gameDateProblem,
  gamesOutside,
  GroupName,
  groupTimeZone,
  type Instant,
  isTableStage,
  LocalDate,
  manualStages,
  type Match,
  matchEdits,
  type MatchEvent,
  type MatchId,
  type MatchPlan,
  mayAddTeams,
  mayRemoveTeam,
  nextSeason,
  planOf,
  type PlayerId,
  reconcile,
  resizeTeam,
  sameBoardTeam,
  sameDates,
  samePlan,
  sameSettings,
  sameStages,
  sameUses,
  settingsOf,
  squadOf,
  standingRulings,
  storedUses,
  type TeamId,
  teamRoster,
  uncountedGames,
  type VenueId,
  withdrawalsOf,
} from '@repo/domain'
import { castAwardBallot } from '../ballots'
import { playerIdFor } from '../person-player'
import { membershipsOf } from '../standing'
import {
  actingInCompetition,
  allow,
  championshipData,
  checkedSlug,
  checkUses,
  competitionCourts,
  competitionMatches,
  type Context,
  eventBase,
  found,
  foundGroup,
  type Handlers,
  joinState,
  planFits,
  played,
  probesOf,
  refuse,
  refuseIdThatIsAnAddress,
  refuseStandingMoney,
  releaseCourts,
  signedIn,
  standingOf,
  teamAvatar,
  withAddresses,
} from './shared'

function refuseAwardBallot(refusal: AwardBallotRefusal): never {
  switch (refusal) {
    case 'notOpen':
      return refuse('conflict', 'The championship has not finished', {
        id: 'notYet',
        subject: 'competition',
      })
    case 'closed':
      return refuse('conflict', 'This poll is closed', { id: 'closed', subject: 'poll' })
    case 'notVoter':
      return refuse('forbidden', 'Only who played the championship ranks it')
    case 'self':
      return refuse('invalid', 'You cannot rank yourself')
    case 'notCandidate':
      return refuse('invalid', 'Rank only who played; for the goalkeeper award, who plays in goal')
  }
}

/**
 * Bring a championship up to date: create the games its format now wants,
 * re-pair unplayed knockout games an earlier result changed, set aside what
 * no longer fits, and keep its status in step with having a champion. Played
 * games are never touched. Returns whether anything changed.
 */
export function settleCompetition(ctx: Context, competitionId: CompetitionId): boolean {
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
  const keepers = plan.keepers
  if (keepers?.home === undefined && keepers?.away === undefined) delete context.keepers
  else context.keepers = keepers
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

function managedCompetition(ctx: Context, competitionId: CompetitionId): Competition {
  const competition = found(ctx.db.get('competitions', competitionId), 'Competition')
  if (competition.groupId === undefined) refuse('forbidden', 'This competition has no organizer')
  allow(ctx, competition.groupId, 'competition.manage')
  return competition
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

/** The handlers of this area, spread into `handlers` in `backend.ts`. */
export const championshipsHandlers = {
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
      refuse('conflict', 'This competition id is taken', { id: 'alreadySaved' })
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
    if (competition.status === 'finished')
      refuse('conflict', 'This competition is over', { id: 'over', subject: 'competition' })
    for (const id of input.add) found(ctx.db.get('players', id), 'Player')
    if (competition.groupId !== undefined) {
      const members = new Set(
        membershipsOf(ctx.db)
          .filter((row) => row.groupId === competition.groupId)
          .map((row) => row.playerId),
      )
      if (input.add.some((id) => !members.has(id))) refuse('invalid', 'Not a player of this group')
    }
    const rostered = new Set([...competition.teams.flatMap(teamRoster), ...keepersOf(competition)])
    if (input.remove.some((id) => rostered.has(id))) {
      refuse('conflict', 'This player is on a team: they leave it first', { id: 'onTeam' })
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
    if (competition.status === 'finished')
      refuse('conflict', 'This competition is over', { id: 'over', subject: 'competition' })
    const matches = competitionMatches(ctx, competition.id)
    const teams = [...competition.teams]
    const joining: PlayerId[] = []
    for (const change of input.changes) {
      const index = teams.findIndex((team) => team.id === change.teamId)
      if (!sameBoardTeam(teams[index] ?? null, change.before)) {
        refuse('conflict', 'Someone changed this team', { id: 'changed', subject: 'team' })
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
          refuse('conflict', 'This team has games: it withdraws instead', {
            id: 'played',
            subject: 'team',
          })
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
      else
        refuse('conflict', 'No team can join this competition now', {
          id: 'closed',
          subject: 'competition',
        })
    }
    const problem = competitionTeamsProblem(teams, {
      competition,
      before: competition.teams,
      rulings: ctx.db.rows('rulings').filter((row) => row.competitionId === competition.id),
      now: ctx.now,
    })
    if (problem === 'closed')
      refuse('conflict', 'Registration is closed', { id: 'closed', subject: 'competition' })
    if (problem !== undefined) refuse('invalid', problem)
    /* The shared goalkeepers change with the rosters, compare-and-set (architecture.md 18). */
    const keepers = input.keepers
    if (keepers && !sameKeepers(keepersOf(competition), keepers.before)) {
      refuse('conflict', 'Someone changed the goalkeepers', { id: 'changed', subject: 'team' })
    }
    const listed = keepers ? keepers.after : keepersOf(competition)
    if (keepersOnTeams(teams, listed).length > 0) {
      refuse('invalid', 'A shared goalkeeper is on no roster')
    }
    /* A newcomer to the list is a newcomer to the championship: after registration closes, only who it already has. */
    const signed = new Set(competitionPlayers(competition))
    const newcomers = listed.filter((id) => !signed.has(id))
    if (newcomers.length > 0 && !registrationOpen(competition, ctx.now)) {
      refuse('conflict', 'Registration is closed', { id: 'closed', subject: 'competition' })
    }
    joining.push(...newcomers)
    if (competition.groupId !== undefined) {
      const members = new Set(
        membershipsOf(ctx.db)
          .filter((row) => row.groupId === competition.groupId)
          .map((row) => row.playerId),
      )
      if (joining.some((id) => !members.has(id))) refuse('invalid', 'Not a player of this group')
    }
    /* Whoever leaves a team or the goalkeepers stays signed up, waiting for another place. */
    const next: Competition = { ...competition, teams, players: competitionPlayers(competition) }
    if (keepers) {
      next.players = [...new Set([...(next.players ?? []), ...keepers.after])]
      if (keepers.after.length === 0) delete next.keepers
      else next.keepers = [...keepers.after]
    }
    ctx.db.put('competitions', next)
  },
  scheduleCompetitionMatch(ctx, input) {
    const competition = managedCompetition(ctx, input.competitionId)
    if (!manualStages(competition).some((stage) => stage.id === input.stageId)) {
      refuse('conflict', 'This stage takes no games by hand', { id: 'notNow' })
    }
    if (ctx.db.get('matches', input.matchId))
      refuse('conflict', 'This match id is taken', { id: 'alreadySaved' })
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
      if (!samePlan(planOf(match), before))
        refuse('conflict', 'Someone changed this game', { id: 'changed', subject: 'match' })
      const edits = matchEdits(competition, match, played(ctx, match))
      const repaired =
        before.homeTeamId !== after.homeTeamId ||
        before.awayTeamId !== after.awayTeamId ||
        before.round !== after.round
      if (repaired && !edits.has('pairing'))
        refuse('conflict', 'Who plays this game is decided', { id: 'changed', subject: 'match' })
      const moved =
        before.scheduledAt !== after.scheduledAt ||
        before.courtId !== after.courtId ||
        before.postponed !== after.postponed ||
        before.refereeId !== after.refereeId ||
        !samePlan({ ...before, reinforcements: after.reinforcements }, before) ||
        !samePlan({ ...before, keepers: after.keepers }, before)
      if (moved && !edits.has('schedule'))
        refuse('conflict', 'This game was played', { id: 'over', subject: 'match' })
      planFits(ctx, competition, after)
      /* A goalkeeper named for a goal is one of the shared ones; a stale name is only not read. */
      const named = [after.keepers?.home, after.keepers?.away].filter((id) => id !== undefined)
      const listed = new Set(keepersOf(competition))
      if (!samePlan({ ...before, keepers: after.keepers }, before)) {
        if (named.some((id) => !listed.has(id))) refuse('invalid', 'Not a shared goalkeeper')
      }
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
      refuse('conflict', 'This game was played', { id: 'over', subject: 'match' })
    }
    ctx.db.put('matchEvents', { ...base, type: 'walkover', absent: input.absent })
  },
  abandonMatch(ctx, input) {
    const { match, base } = eventBase(ctx, input)
    if (match.context.kind !== 'competition')
      refuse('invalid', 'Only a competition game is abandoned')
    const { context } = match
    const competition = found(ctx.db.get('competitions', context.competitionId), 'Competition')
    if (competition.status === 'finished')
      refuse('conflict', 'This competition is over', { id: 'over', subject: 'competition' })
    const events = ctx.db.rows('matchEvents').filter((event) => event.matchId === match.id)
    const before = abandonmentOf(events)
    if (match.status === 'scheduled' && before !== 'resume') {
      refuse('conflict', 'A game is abandoned once it started', { id: 'notYet', subject: 'match' })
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
      if (replayed) refuse('conflict', 'The game was already played again', { id: 'alreadyDone' })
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
    if (ctx.db.get('rulings', input.rulingId))
      refuse('conflict', 'This ruling id is taken', { id: 'alreadySaved' })
    const { body } = input
    const teams = new Set(competition.teams.map((team) => team.id))
    const standing = standingRulings(
      ctx.db.rows('rulings').filter((row) => row.competitionId === competition.id),
    )
    switch (body.kind) {
      case 'withdrawal':
        if (!teams.has(body.teamId)) refuse('invalid', 'Not a team of this competition')
        if (withdrawalsOf(standing).has(body.teamId))
          refuse('conflict', 'This team already left', { id: 'gone', subject: 'team' })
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
          refuse('conflict', 'There is no such ruling standing', { id: 'gone' })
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
      refuse('conflict', 'Someone changed the format', { id: 'changed', subject: 'competition' })
    }
    /* A stage with played games stays: they are facts. */
    const kept = new Set(input.after.map((stage) => stage.id))
    const orphaned = competitionMatches(ctx, competition.id).some(
      (match) =>
        match.context.kind === 'competition' &&
        !kept.has(match.context.stageId) &&
        played(ctx, match),
    )
    if (orphaned)
      refuse('conflict', 'A stage that has played games cannot be removed', { id: 'played' })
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
    if (after.some((id) => !before.has(id)))
      refuse('conflict', 'A played game would stop counting', { id: 'played' })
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
      refuse('conflict', 'Someone changed these settings', {
        id: 'changed',
        subject: 'competition',
      })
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
      refuse('conflict', 'Someone changed these dates', { id: 'changed', subject: 'competition' })
    }
    const outside = gamesOutside(competition, input.after, competitionMatches(ctx, competition.id))
    /* Everything is checked before anything is written. */
    for (const match of outside) {
      if (!matchEdits(competition, match, played(ctx, match)).has('schedule')) {
        refuse('conflict', 'A game played or in progress falls outside these dates', {
          id: 'played',
        })
      }
    }
    const agreed = new Set(input.unschedule)
    if (outside.length !== agreed.size || outside.some((match) => !agreed.has(match.id))) {
      refuse('conflict', 'The games outside these dates are not the ones agreed to', {
        id: 'changed',
        subject: 'competition',
      })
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
      if (started)
        refuse('conflict', 'Its games have begun: the format and the size stay', {
          id: 'started',
          subject: 'competition',
        })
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
      refuse('conflict', 'This award already has a poll', { id: 'already', subject: 'poll' })
    }
    if (existing === undefined && ctx.db.get('competitionPolls', input.pollId)) {
      refuse('conflict', 'This poll id is taken', { id: 'alreadySaved' })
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
    }
    /* A vote opened by its first ballot stores no array: its ballots are rows (row shape 16, C30.11). */
    if (existing === undefined) ctx.db.put('competitionPolls', poll)
    castAwardBallot(
      ctx.db,
      poll,
      voter,
      input.ranking.length === 0
        ? undefined
        : {
            voterId: voter,
            voice: organizer ? ('organizer' as const) : ('player' as const),
            ranking: input.ranking,
            at: ctx.now,
          },
    )
  },
  closeCompetitionVote(ctx, input) {
    const competition = managedCompetition(ctx, input.competitionId)
    const vote = awardVote(competition, ctx.now)
    if (vote.kind === 'waiting')
      refuse('conflict', 'The championship has not finished', {
        id: 'notYet',
        subject: 'competition',
      })
    if (vote.kind === 'closed')
      refuse('conflict', 'This vote is closed', { id: 'closed', subject: 'poll' })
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
      refuse('conflict', 'Someone changed these places', { id: 'changed', subject: 'competition' })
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
  createSeries(ctx, input) {
    if (ctx.db.get('series', input.seriesId))
      refuse('conflict', 'This series id is taken', { id: 'alreadySaved' })
    const competitions = input.divisions.map((id) => managedCompetition(ctx, id))
    const groups = new Set(competitions.map((row) => row.groupId))
    if (groups.size !== 1) refuse('invalid', 'The divisions of a series belong to one group')
    if (competitions.some((row) => row.series !== undefined)) {
      refuse('conflict', 'A competition is already in a series', { id: 'already' })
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
    if (last.length === 0)
      refuse('conflict', 'The season before this one does not exist', { id: 'gone' })
    if (
      cups.some((row) => row.series?.seriesId === series.id && row.series.season === input.season)
    ) {
      refuse('conflict', 'This season has started', { id: 'started' })
    }
    for (const competition of last) managedCompetition(ctx, competition.id)
    const plan = nextSeason(
      series,
      last.map((competition) => ({
        competition,
        view: championshipData(ctx, competition).view,
      })),
    )
    if (!plan)
      refuse('conflict', 'Every division must finish first', {
        id: 'notYet',
        subject: 'competition',
      })
    if (input.divisions.length !== plan.length) refuse('invalid', 'One competition per division')
    const everyone = new Map<TeamId, CompetitionTeam>(
      last.flatMap((competition) => competition.teams.map((team) => [team.id, team] as const)),
    )
    plan.forEach((division, index) => {
      const target = input.divisions[index]
      const source = last.find((row) => row.id === division.from)
      if (!target || !source) return
      if (ctx.db.get('competitions', target.competitionId)) {
        refuse('conflict', 'This competition id is taken', { id: 'alreadySaved' })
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
  deleteCompetition(ctx, input) {
    const competition = managedCompetition(ctx, input.competitionId)
    const actor = actingInCompetition(ctx, competition.id)
    if (competition.series !== undefined) {
      refuse('conflict', 'A division of a series is not deleted', { id: 'notNow' })
    }
    const groupId = competition.groupId
    if (groupId !== undefined) {
      refuseStandingMoney(ctx, groupId, { competitionId: competition.id })
    }
    releaseCourts(ctx, { competitions: [competition.id] })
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
} satisfies Handlers
