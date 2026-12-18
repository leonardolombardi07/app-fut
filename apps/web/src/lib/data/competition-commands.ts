import {
  CompetitionId,
  GroupId,
  MatchEventId,
  MembershipId,
  MatchId,
  RulingId,
  resetTargets,
  SeriesId,
  TeamId,
  planOf,
  type PlayerId,
  sameSettings,
  type AbandonDecision,
  type CompetitionSettings,
  type MatchMinute,
  reverseChanges,
  samePlan,
  teamChanges,
  type BoardTeam,
  type Discipline,
  type GameFormat,
  type MatchPlan,
  type RulingBody,
  type Score,
  type Stage,
  type StageId,
  type KeepersChange,
  type TeamChange,
  type TeamColours,
  type TeamSize,
  type VenueUse,
  type CompetitionDates,
  datesOf,
  sameDates,
  type LocalDateTime,
  type Slug,
  competitionPlayers,
  membershipOfPlayer,
  teamRoster,
} from '@repo/domain'
import { newId, now } from './clock'
import { rowNow, rowsNow } from './subjects/rows'
import { saveDecider, type DeciderInput } from './commands'
import { stamp } from './match-log'
import { reportStale, send } from './send'
import { puts, sendWaiting } from './send-waiting'
import { boardTeam, keepersChange } from './team-commands'
import { showRemoved, type RemovedLabel } from './toast-store'

/*
 * Running a championship. Confirmed first but for who is signed up: the
 * server generates games from teams, results and formats, so the screen
 * shows what it decided (architecture.md 9, 11, 19).
 */

/** A new championship from a preset's stages. The server creates its first games. */
export async function createChampionship(input: {
  name: string
  format: GameFormat
  groupId?: string
  venueId?: string
  /** More venues than the main one: only with `venueId`. */
  places?: VenueUse[]
  preset?: string
  stages: Stage[]
  playersPerTeam: TeamSize
  /** When it starts and ends, on the clock of its time zone. */
  startsAt: LocalDateTime
  endsAt: LocalDateTime
  matchMinutes: number
  restMinutes: number
  /** Absent: the server's default. Given when copied from another championship. */
  discipline?: Discipline
  timeZone?: string
  /** A team with no name goes without one: it is called by its place. */
  teams: { name?: string; colours?: TeamColours }[]
  /** Picked one by one: never the whole group by default. */
  players?: PlayerId[]
  /** Made beforehand when something asks about it first, as whether an address is free for it. */
  competitionId?: CompetitionId
  /**
   * A championship of no group the creator had: a group is made for it, the
   * creator its organizer (C27.2). Its page is published from the start, by
   * `address`.
   */
  newGroup?: { name: string }
  address?: Slug
}): Promise<CompetitionId | undefined> {
  const { competitionId = newCompetitionId(), newGroup, ...rest } = input
  const applied = await send('createCompetition', {
    ...rest,
    competitionId,
    ...(newGroup === undefined
      ? {}
      : {
          newGroup: {
            groupId: GroupId.parse(newId()),
            membershipId: MembershipId.parse(newId()),
            name: newGroup.name,
          },
        }),
    teams: input.teams.map((team) => ({ ...team, teamId: TeamId.parse(newId()) })),
  })
  return applied ? competitionId : undefined
}

/** A championship's id, made by the caller (architecture.md section 5). */
export function newCompetitionId(): CompetitionId {
  return CompetitionId.parse(newId())
}

/**
 * Sign players up for a championship or take them off, one or a few at a
 * time. Optimistic (architecture.md 9): the list changes at the tap and the
 * command waits on the device, since adding and removing names commutes with
 * anyone else's; the teams stay confirmed. A player on a team leaves it first,
 * so taking one off is not sent. Resolves once it shows.
 */
export function changeCompetitionPlayers(input: {
  competitionId: CompetitionId
  add: readonly PlayerId[]
  remove: readonly PlayerId[]
}): Promise<boolean> {
  const { competitionId } = input
  const competition = rowNow('competitions', competitionId)
  if (competition === undefined || competition.status === 'finished') {
    return Promise.resolve(reportStale())
  }
  const rostered = new Set(competition.teams.flatMap(teamRoster))
  if (input.remove.some((id) => rostered.has(id))) return Promise.resolve(reportStale())
  const add = [...input.add]
  const remove = [...input.remove]
  /* Someone this device does not hold as a member: the API says whether they may join. */
  const { groupId } = competition
  if (
    groupId !== undefined &&
    add.some((id) => {
      const player = rowNow('players', id)
      return player === undefined || membershipOfPlayer(player)?.groupId !== groupId
    })
  ) {
    return send('changeCompetitionPlayers', { competitionId, add, remove })
  }
  const removed = new Set(remove)
  /* As the handler writes it. */
  const players = [...new Set([...competitionPlayers(competition), ...add])].filter(
    (id) => !removed.has(id),
  )
  return sendWaiting(
    'changeCompetitionPlayers',
    { competitionId, add, remove },
    puts('competitions', { ...competition, players }),
  ).shown.then(() => true)
}

/** A competition's teams as stored now, in board order. */
export function competitionTeams(competitionId: CompetitionId): BoardTeam[] {
  const competition = rowNow('competitions', competitionId)
  return (competition?.teams ?? [])
    .map(boardTeam)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
}

function applyChanges(
  competitionId: CompetitionId,
  changes: readonly TeamChange[],
  keepers?: KeepersChange,
) {
  if (changes.length === 0 && keepers === undefined) return Promise.resolve(true)
  return send('changeCompetitionTeams', {
    competitionId,
    changes: [...changes],
    ...(keepers === undefined ? {} : { keepers }),
  })
}

/**
 * Rosters, names, colours, a team joining or leaving: compare-and-set like a
 * session's board. `removed` is for an edit that deletes a team on one tap,
 * as `editTeams`: the toast offers to put it back, refused if those teams
 * changed since.
 */
export async function editCompetitionTeams(input: {
  competitionId: CompetitionId
  before: readonly BoardTeam[]
  after: readonly BoardTeam[]
  removed?: RemovedLabel
  /** The championship's shared goalkeepers as seen and as they become; absent, they stay. */
  keepers?: { before: readonly PlayerId[]; after: readonly PlayerId[] }
}): Promise<boolean> {
  const { competitionId, removed } = input
  const changes = teamChanges(input.before.map(boardTeam), input.after.map(boardTeam))
  const keepers = input.keepers && keepersChange(input.keepers.before, input.keepers.after)
  if (!(await applyChanges(competitionId, changes, keepers))) return false
  if (removed !== undefined) {
    const back = keepers && { before: keepers.after, after: keepers.before }
    showRemoved(removed, () => applyChanges(competitionId, reverseChanges(changes), back))
  }
  return true
}

type PlanChange = { matchId: MatchId; before: MatchPlan; after: MatchPlan }

/**
 * When, where and between whom: one game, a postponed round, or an
 * auto-scheduled day, as one change. Compare-and-set on each game's plan.
 */
export function planGames(input: {
  competitionId: CompetitionId
  plans: readonly { matchId: MatchId; after: MatchPlan }[]
}): Promise<boolean> {
  const changes: PlanChange[] = input.plans.flatMap(({ matchId, after }) => {
    const match = rowNow('matches', matchId)
    if (!match) return []
    const before = planOf(match)
    return samePlan(before, after) ? [] : [{ matchId, before, after }]
  })
  if (changes.length === 0) return Promise.resolve(true)
  return send('planMatches', { competitionId: input.competitionId, changes })
}

/** A game added by hand to a table stage. Discarding it is the way back. */
export async function addGame(input: {
  competitionId: CompetitionId
  stageId: StageId
  plan: MatchPlan
}): Promise<MatchId | undefined> {
  const matchId = MatchId.parse(newId())
  return (await send('scheduleCompetitionMatch', { ...input, matchId })) ? matchId : undefined
}

/** A W.O.: who did not come. */
export function recordWalkover(input: {
  matchId: MatchId
  absent: 'home' | 'away' | 'both'
}): Promise<boolean> {
  const base = stamp(input.matchId)
  if (base === undefined) return Promise.resolve(false)
  return send('recordWalkover', {
    eventId: base.id,
    matchId: base.matchId,
    at: base.at,
    seq: base.seq,
    absent: input.absent,
  })
}

/**
 * A ruling: a withdrawal, points taken, a draw of lots, or taking one back.
 * Confirmed first: others act on it.
 */
export function issueRuling(input: {
  competitionId: CompetitionId
  reason: string
  body: RulingBody
}): Promise<boolean> {
  return send('issueRuling', { ...input, rulingId: RulingId.parse(newId()) })
}

/** A new format. Confirmed, with the impact shown before. */
export function changeStages(input: {
  competitionId: CompetitionId
  before: Stage[]
  after: Stage[]
}): Promise<boolean> {
  return send('changeStages', input)
}

/** A discarded game back in play. */
export function restoreGame(input: { matchId: MatchId }): Promise<boolean> {
  return send('restoreMatch', input)
}

/**
 * A game back to before kick-off, to start its Dia do jogo again (C13.9):
 * every line that stands now is voided in one write, never deleted, and the
 * table, bracket and numbers follow. Confirmed first; the screen asks before.
 */
export function resetGame(input: { matchId: MatchId }): Promise<boolean> {
  const lines = resetTargets(
    rowsNow('matchEvents').filter((event) => event.matchId === input.matchId),
  )
  return send('resetGame', {
    matchId: input.matchId,
    at: now(),
    voids: lines.map((line) => ({ eventId: MatchEventId.parse(newId()), targetId: line.id })),
  })
}

/**
 * A championship result entered after the fact: the game starts, its goals
 * are logged and it ends, confirmed. The format moves on from it: a wrong result is
 * corrected in the game's log. What settled a level game (extra time, a
 * shoot-out, who won) is written after the goals and before the end, so the
 * bracket moves once. `extraGoals`: that many of each side's goals, the last
 * ones, were scored in extra time (with `period` only).
 */
export async function recordResult(
  input: {
    matchId: MatchId
    home: number
    away: number
    extraGoals?: Score
  } & DeciderInput,
): Promise<boolean> {
  const match = rowNow('matches', input.matchId)
  if (!match) return false
  if (match.status === 'scheduled') {
    if (!(await send('startMatch', { matchId: input.matchId, at: now() }))) return false
  }
  const extra =
    input.period === undefined ? { home: 0, away: 0 } : (input.extraGoals ?? { home: 0, away: 0 })
  const scorers = [
    ...Array.from({ length: input.home }, (_, index) => ({
      teamId: match.homeTeamId,
      extraTime: index >= input.home - extra.home,
    })),
    ...Array.from({ length: input.away }, (_, index) => ({
      teamId: match.awayTeamId,
      extraTime: index >= input.away - extra.away,
    })),
  ]
  for (const { teamId, extraTime } of scorers) {
    const base = stamp(input.matchId)
    if (base === undefined) return false
    const ok = await send('recordGoal', {
      eventId: base.id,
      matchId: base.matchId,
      at: base.at,
      seq: base.seq,
      teamId,
      ...(extraTime ? { extraTime: true as const } : {}),
    })
    if (!ok) return false
  }
  const { period, shootout, decider } = input
  const settled = await saveDecider({
    matchId: input.matchId,
    ...(period === undefined ? {} : { period }),
    ...(shootout === undefined ? {} : { shootout }),
    ...(decider === undefined ? {} : { decider }),
  })
  if (!settled) return false
  return send('finishMatch', { matchId: input.matchId, at: now() })
}

/**
 * A game that stopped before its end, or the decision about it: confirmed
 * and kept in the history, never taken back. A different decision is a
 * new one (architecture.md 11).
 */
export function abandonGame(input: {
  matchId: MatchId
  decision: AbandonDecision
  minute?: MatchMinute
}): Promise<boolean> {
  const base = stamp(input.matchId)
  if (base === undefined) return Promise.resolve(false)
  return send('abandonMatch', {
    eventId: base.id,
    matchId: base.matchId,
    at: base.at,
    seq: base.seq,
    decision: input.decision,
    ...(input.minute === undefined ? {} : { minute: input.minute }),
  })
}

/**
 * Give the championship its own address, `/c/{slug}`, or take it away with
 * `null`. Confirmed first: the address is checked against every other one.
 */
export function setCompetitionAddress(input: {
  competitionId: CompetitionId
  slug: Slug | null
}): Promise<boolean> {
  return send('setCompetitionAddress', input)
}

/**
 * Rename the championship, or change its game format or players per team.
 * Only what is given changes; a format alone keeps the size. Confirmed first:
 * the server refuses the format and the size once a game has a date or has
 * been played (`competitionPlayStarted`), and a new size reshapes every
 * team's lineup there.
 */
export function updateCompetition(input: {
  competitionId: CompetitionId
  name?: string
  format?: GameFormat
  playersPerTeam?: TeamSize
}): Promise<boolean> {
  return send('updateCompetition', input)
}

/**
 * Timing, discipline, registration, availability or referees: a live edit,
 * compare-and-set on all of them.
 */
export function changeSettings(input: {
  competitionId: CompetitionId
  before: CompetitionSettings
  after: CompetitionSettings
}): Promise<boolean> {
  const { competitionId, before, after } = input
  if (sameSettings(before, after)) return Promise.resolve(true)
  return send('changeCompetitionSettings', { competitionId, before, after })
}

/**
 * When the championship starts and ends: compare-and-set. `unschedule` names
 * the planned games outside the new dates that the organizer agreed to send
 * back to "sem data"; without them the change is refused while any is outside.
 */
export function setCompetitionDates(input: {
  competitionId: CompetitionId
  after: CompetitionDates
  unschedule?: readonly MatchId[]
}): Promise<boolean> {
  const competition = rowNow('competitions', input.competitionId)
  if (!competition) return Promise.resolve(reportStale())
  const before = datesOf(competition)
  if (sameDates(before, input.after)) return Promise.resolve(true)
  return send('setCompetitionDates', {
    competitionId: input.competitionId,
    before,
    after: input.after,
    unschedule: [...(input.unschedule ?? [])],
  })
}

/** The viewer read a championship's notices. It changes nothing shared. */
export function markNoticesSeen(input: { competitionId: CompetitionId }): Promise<boolean> {
  return send('markNoticesSeen', input)
}

/**
 * Championships become the divisions of a league played season after
 * season. Confirmed first: the seasons that follow read it.
 */
export async function createSeries(input: {
  name: string
  movement: number
  divisions: CompetitionId[]
}): Promise<SeriesId | undefined> {
  const seriesId = SeriesId.parse(newId())
  return (await send('createSeries', { ...input, seriesId })) ? seriesId : undefined
}

/**
 * The next season: one championship per division with the teams promotion
 * and relegation send there. Confirmed, with the move shown before; the
 * server creates the games.
 */
export async function startSeason(input: {
  seriesId: SeriesId
  season: number
  names: string[]
}): Promise<CompetitionId[] | undefined> {
  const divisions = input.names.map((name) => ({
    competitionId: CompetitionId.parse(newId()),
    name,
  }))
  const ok = await send('startSeason', {
    seriesId: input.seriesId,
    season: input.season,
    divisions,
  })
  return ok ? divisions.map((division) => division.competitionId) : undefined
}
