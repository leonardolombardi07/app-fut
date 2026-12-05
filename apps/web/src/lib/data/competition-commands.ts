import {
  CompetitionId,
  type MatchEventId,
  MatchId,
  RulingId,
  SeriesId,
  TeamId,
  planOf,
  competitionPlayers,
  squadOf,
  type PlayerId,
  sameSettings,
  settingsOf,
  type AbandonDecision,
  type CompetitionSettings,
  type MatchMinute,
  reverseChanges,
  samePlan,
  sameBoardTeam,
  teamChanges,
  type BoardTeam,
  type Discipline,
  type GameFormat,
  type MatchPlan,
  type RulingBody,
  type Stage,
  type StageId,
  type TeamChange,
  type TeamColours,
  type TeamSize,
  type VenueUse,
} from '@repo/domain'
import { newId, now } from './clock'
import { collections } from './collections'
import { remember, type ChangeLabel } from './history'
import { stamp } from './match-log'
import { reportStale, send } from './send'
import { boardTeam } from './team-commands'

/*
 * Running a championship. Everything here is confirmed first: the server
 * generates games from teams, results and formats, so the screen shows what
 * it decided. Rosters, plans and W.O. are in the undo history; rulings and
 * format changes are public statements and are not (architecture.md 11, 19).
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
  matchMinutes: number
  restMinutes: number
  /** Absent: the server's default. Given when copied from another championship. */
  discipline?: Discipline
  timeZone?: string
  /** A team with no name goes without one: it is called by its place. */
  teams: { name?: string; colours?: TeamColours }[]
  /** Picked one by one: never the whole group by default. */
  players?: PlayerId[]
}): Promise<CompetitionId | undefined> {
  const competitionId = CompetitionId.parse(newId())
  const applied = await send('createCompetition', {
    ...input,
    competitionId,
    teams: input.teams.map((team) => ({ ...team, teamId: TeamId.parse(newId()) })),
  })
  return applied ? competitionId : undefined
}

/** Who is signed up now, rosters included. */
function signedUp(competitionId: CompetitionId): ReadonlySet<PlayerId> {
  const competition = collections().competitions.get(competitionId)
  return new Set(competition ? competitionPlayers(competition) : [])
}

function sendPlayers(
  competitionId: CompetitionId,
  add: readonly PlayerId[],
  remove: readonly PlayerId[],
) {
  return send('changeCompetitionPlayers', { competitionId, add: [...add], remove: [...remove] })
}

/**
 * Sign players up for a championship or take them off, one or a few at a
 * time. Confirmed first like the rosters, and undoable while those players
 * are still as this left them: an undo never takes off someone placed on a
 * team since, nor signs up again someone another organizer took off.
 */
export async function changeCompetitionPlayers(input: {
  competitionId: CompetitionId
  add: readonly PlayerId[]
  remove: readonly PlayerId[]
  label: ChangeLabel
}): Promise<boolean> {
  const { competitionId, add, remove } = input
  if (!(await sendPlayers(competitionId, add, remove))) return false
  function standsAt(end: 'before' | 'after'): boolean {
    const now = signedUp(competitionId)
    const rostered = new Set(
      competitionTeams(competitionId).flatMap((team) => squadOf(team.lineup)),
    )
    const inNow = end === 'after' ? add : remove
    const outNow = end === 'after' ? remove : add
    return (
      inNow.every((id) => now.has(id) && !rostered.has(id)) && outNow.every((id) => !now.has(id))
    )
  }
  remember({
    label: input.label,
    announce: remove.length > 0,
    undo: () =>
      standsAt('after') ? sendPlayers(competitionId, remove, add) : Promise.resolve(reportStale()),
    redo: () =>
      standsAt('before') ? sendPlayers(competitionId, add, remove) : Promise.resolve(reportStale()),
  })
  return true
}

/** A competition's teams as stored now, in board order. */
export function competitionTeams(competitionId: CompetitionId): BoardTeam[] {
  const competition = collections().competitions.get(competitionId)
  return (competition?.teams ?? [])
    .map(boardTeam)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
}

function standAt(
  competitionId: CompetitionId,
  changes: readonly TeamChange[],
  end: 'before' | 'after',
): boolean {
  const teams = competitionTeams(competitionId)
  return changes.every((change) =>
    sameBoardTeam(teams.find((team) => team.id === change.teamId) ?? null, change[end]),
  )
}

function applyChanges(competitionId: CompetitionId, changes: readonly TeamChange[]) {
  if (changes.length === 0) return Promise.resolve(true)
  return send('changeCompetitionTeams', { competitionId, changes: [...changes] })
}

/**
 * Rosters, names, colours, a team joining or leaving: compare-and-set like a
 * session's board, and undoable while nobody changed those teams since.
 */
export async function editCompetitionTeams(input: {
  competitionId: CompetitionId
  before: readonly BoardTeam[]
  after: readonly BoardTeam[]
  label: ChangeLabel
  announce?: boolean
}): Promise<boolean> {
  const { competitionId } = input
  const changes = teamChanges(input.before.map(boardTeam), input.after.map(boardTeam))
  if (!(await applyChanges(competitionId, changes))) return false
  remember({
    label: input.label,
    ...(input.announce === undefined ? {} : { announce: input.announce }),
    undo: () =>
      standAt(competitionId, changes, 'after')
        ? applyChanges(competitionId, reverseChanges(changes))
        : Promise.resolve(reportStale()),
    redo: () =>
      standAt(competitionId, changes, 'before')
        ? applyChanges(competitionId, changes)
        : Promise.resolve(reportStale()),
  })
  return true
}

type PlanChange = { matchId: MatchId; before: MatchPlan; after: MatchPlan }

function plansStandAt(changes: readonly PlanChange[], end: 'before' | 'after'): boolean {
  return changes.every((change) => {
    const match = collections().matches.get(change.matchId)
    return match !== undefined && samePlan(planOf(match), change[end])
  })
}

function sendPlans(competitionId: CompetitionId, changes: readonly PlanChange[]) {
  return send('planMatches', { competitionId, changes: [...changes] })
}

/**
 * When, where and between whom: one game, a postponed round, or an
 * auto-scheduled day, as one change and one step of undo.
 */
export async function planGames(input: {
  competitionId: CompetitionId
  plans: readonly { matchId: MatchId; after: MatchPlan }[]
  label: ChangeLabel
  announce?: boolean
}): Promise<boolean> {
  const changes = input.plans.flatMap(({ matchId, after }) => {
    const match = collections().matches.get(matchId)
    if (!match) return []
    const before = planOf(match)
    return samePlan(before, after) ? [] : [{ matchId, before, after }]
  })
  if (changes.length === 0) return true
  const { competitionId } = input
  if (!(await sendPlans(competitionId, changes))) return false
  const back = changes.map(({ matchId, before, after }) => ({
    matchId,
    before: after,
    after: before,
  }))
  remember({
    label: input.label,
    ...(input.announce === undefined ? {} : { announce: input.announce }),
    undo: () =>
      plansStandAt(changes, 'after')
        ? sendPlans(competitionId, back)
        : Promise.resolve(reportStale()),
    redo: () =>
      plansStandAt(changes, 'before')
        ? sendPlans(competitionId, changes)
        : Promise.resolve(reportStale()),
  })
  return true
}

/** A game added by hand to a table stage. Undone by discarding it. */
export async function addGame(input: {
  competitionId: CompetitionId
  stageId: StageId
  plan: MatchPlan
}): Promise<MatchId | undefined> {
  const matchId = MatchId.parse(newId())
  if (!(await send('scheduleCompetitionMatch', { ...input, matchId }))) return undefined
  remember({
    label: { id: 'change.game.added' },
    undo: () => send('discardMatch', { matchId }),
    redo: () => send('restoreMatch', { matchId }),
  })
  return matchId
}

/** A W.O.: who did not come. Undone by voiding it, redone by recording it again. */
export async function recordWalkover(input: {
  matchId: MatchId
  absent: 'home' | 'away' | 'both'
}): Promise<boolean> {
  let current: MatchEventId | undefined
  async function record(): Promise<boolean> {
    const base = stamp(input.matchId)
    const ok = await send('recordWalkover', {
      eventId: base.id,
      matchId: base.matchId,
      at: base.at,
      seq: base.seq,
      absent: input.absent,
    })
    if (ok) current = base.id
    return ok
  }
  if (!(await record())) return false
  remember({
    label: { id: 'change.game.walkover' },
    announce: true,
    async undo() {
      if (current === undefined) return false
      const base = stamp(input.matchId)
      return send('voidEvent', {
        eventId: base.id,
        matchId: base.matchId,
        at: base.at,
        seq: base.seq,
        targetId: current,
      })
    },
    redo: record,
  })
  return true
}

/**
 * A ruling: a withdrawal, points taken, a draw of lots, or taking one back.
 * Confirmed and never in the undo history: others act on it.
 */
export function issueRuling(input: {
  competitionId: CompetitionId
  reason: string
  body: RulingBody
}): Promise<boolean> {
  return send('issueRuling', { ...input, rulingId: RulingId.parse(newId()) })
}

/** A new format. Confirmed, with the impact shown before; not in the undo history. */
export function changeStages(input: {
  competitionId: CompetitionId
  before: Stage[]
  after: Stage[]
}): Promise<boolean> {
  return send('changeStages', input)
}

/** A discarded game back in play. Undone by discarding it again. */
export async function restoreGame(input: { matchId: MatchId }): Promise<boolean> {
  if (!(await send('restoreMatch', input))) return false
  remember({
    label: { id: 'change.game.restored' },
    undo: () => send('discardMatch', input),
    redo: () => send('restoreMatch', input),
  })
  return true
}

/**
 * A championship result entered after the fact: the game starts, its goals
 * are logged and it ends, confirmed. Like ending a championship game, it is
 * not in the undo history: the format moves on from it. A wrong result is
 * corrected in the game's log.
 */
export async function recordResult(input: {
  matchId: MatchId
  home: number
  away: number
}): Promise<boolean> {
  const match = collections().matches.get(input.matchId)
  if (!match) return false
  if (match.status === 'scheduled') {
    if (!(await send('startMatch', { matchId: input.matchId, at: now() }))) return false
  }
  const scorers = [
    ...Array.from({ length: input.home }, () => match.homeTeamId),
    ...Array.from({ length: input.away }, () => match.awayTeamId),
  ]
  for (const teamId of scorers) {
    const base = stamp(input.matchId)
    const ok = await send('recordGoal', {
      eventId: base.id,
      matchId: base.matchId,
      at: base.at,
      seq: base.seq,
      teamId,
    })
    if (!ok) return false
  }
  return send('finishMatch', { matchId: input.matchId, at: now() })
}

/**
 * A game that stopped before its end, or the decision about it: confirmed
 * and kept in the history, never undone by undo. A different decision is a
 * new one (architecture.md 11).
 */
export function abandonGame(input: {
  matchId: MatchId
  decision: AbandonDecision
  minute?: MatchMinute
}): Promise<boolean> {
  const base = stamp(input.matchId)
  return send('abandonMatch', {
    eventId: base.id,
    matchId: base.matchId,
    at: base.at,
    seq: base.seq,
    decision: input.decision,
    ...(input.minute === undefined ? {} : { minute: input.minute }),
  })
}

function settingsStandAt(competitionId: CompetitionId, settings: CompetitionSettings): boolean {
  const competition = collections().competitions.get(competitionId)
  return competition !== undefined && sameSettings(settingsOf(competition), settings)
}

/**
 * Timing, discipline, registration, availability or referees: a live edit,
 * compare-and-set on all of them, undone by setting them back while nobody
 * changed them since.
 */
export async function changeSettings(input: {
  competitionId: CompetitionId
  before: CompetitionSettings
  after: CompetitionSettings
  label: ChangeLabel
}): Promise<boolean> {
  const { competitionId, before, after } = input
  if (sameSettings(before, after)) return true
  const ok = await send('changeCompetitionSettings', { competitionId, before, after })
  if (!ok) return false
  remember({
    label: input.label,
    undo: () =>
      settingsStandAt(competitionId, after)
        ? send('changeCompetitionSettings', { competitionId, before: after, after: before })
        : Promise.resolve(reportStale()),
    redo: () =>
      settingsStandAt(competitionId, before)
        ? send('changeCompetitionSettings', { competitionId, before, after })
        : Promise.resolve(reportStale()),
  })
  return true
}

/** The viewer read a championship's notices. Not in the undo history: it changes nothing shared. */
export function markNoticesSeen(input: { competitionId: CompetitionId }): Promise<boolean> {
  return send('markNoticesSeen', input)
}

/**
 * Championships become the divisions of a league played season after
 * season. Confirmed and not undone: the seasons that follow read it.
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
