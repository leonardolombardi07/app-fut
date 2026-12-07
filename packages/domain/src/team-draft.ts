import { z } from 'zod'
import {
  maxCompetitionTeams,
  mayAddTeams,
  mayRemoveTeam,
  competitionTeamsProblem,
  type Competition,
  type Ruling,
  type TeamsProblem,
} from './competition'
import { CompetitionId, Instant, PlayerId, SessionId, TeamDraftId, type TeamId } from './ids'
import { squadOf, withoutPlayers } from './lineup'
import { type Match } from './match'
import { BoardTeam, maxBoardTeams, sameBoardTeam, type TeamChange } from './session'

/*
 * A team draft (design/day-teams.md section 7): a free sketch of how a
 * pelada day's teams, or a championship's, could be, kept until someone uses
 * it or deletes it. It is only teams. A match, a statistic and the next match
 * never read it: it becomes the teams through the same command as any board
 * edit (`changeTeams`, `changeCompetitionTeams`).
 */

/** The most drafts one day, or one championship, keeps. */
export const maxTeamDrafts = 30

/**
 * Whose teams a draft sketches: a pelada day's or a championship's. Named
 * `context` as a match's is, so whatever hides a deleted day or championship
 * hides its drafts too.
 */
export const TeamDraftContext = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('session'), sessionId: SessionId }),
  z.object({ kind: z.literal('competition'), competitionId: CompetitionId }),
])
export type TeamDraftContext = z.infer<typeof TeamDraftContext>

/** Whether two contexts are the same day or the same championship. */
export function sameDraftContext(a: TeamDraftContext, b: TeamDraftContext): boolean {
  return a.kind === 'session'
    ? b.kind === 'session' && a.sessionId === b.sessionId
    : b.kind === 'competition' && a.competitionId === b.competitionId
}

export const TeamDraftName = z.string().trim().min(1).max(40)
export type TeamDraftName = z.infer<typeof TeamDraftName>

export const TeamDraft = z.object({
  id: TeamDraftId,
  context: TeamDraftContext,
  /** Its number among the day's (or the championship's) drafts, given once: what it is called while it has no name. */
  number: z.number().int().min(1).max(999),
  name: TeamDraftName.optional(),
  /** The teams as the board edits them, in board order. Who waits is never stored. */
  teams: z.array(BoardTeam).max(maxBoardTeams),
  createdBy: PlayerId,
  createdAt: Instant,
})
export type TeamDraft = z.infer<typeof TeamDraft>

/** Teams in the order a draft stores them: the board's. */
function inBoardOrder(teams: readonly BoardTeam[]): BoardTeam[] {
  return [...teams].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
}

/**
 * A draft's teams after changes, or `undefined` when a change no longer
 * starts from what the draft has (compare-and-set, as for a day's teams).
 * The server and the screen both store exactly this.
 */
export function draftTeamsAfter(
  teams: readonly BoardTeam[],
  changes: readonly TeamChange[],
): BoardTeam[] | undefined {
  const byId = new Map<TeamId, BoardTeam>(teams.map((team) => [team.id, team]))
  for (const { teamId, before, after } of changes) {
    if (!sameBoardTeam(byId.get(teamId) ?? null, before)) return undefined
    if (after === null) byId.delete(teamId)
    else byId.set(teamId, after)
  }
  return inBoardOrder([...byId.values()])
}

/** A draft under another name. `null`: called by its number again. */
export function namedDraft(draft: TeamDraft, name: TeamDraftName | null): TeamDraft {
  const { id, context, number, teams, createdBy, createdAt } = draft
  return {
    id,
    context,
    number,
    ...(name === null ? {} : { name }),
    teams,
    createdBy,
    createdAt,
  }
}

/** The number a new draft of a day takes: one past the highest there is. */
export function nextDraftNumber(drafts: readonly Pick<TeamDraft, 'number'>[]): number {
  return Math.min(999, Math.max(0, ...drafts.map((draft) => draft.number)) + 1)
}

/** Whether two sets of teams are the same teams, whatever order they come in. */
export function sameBoard(a: readonly BoardTeam[], b: readonly BoardTeam[]): boolean {
  if (a.length !== b.length) return false
  const others = new Map<TeamId, BoardTeam>(b.map((team) => [team.id, team]))
  return a.every((team) => sameBoardTeam(team, others.get(team.id) ?? null))
}

/** A draft read against who is present now. */
export type DraftCheck = {
  /** In one of its teams, and not present any more. */
  gone: PlayerId[]
  /** Present, and in none of its teams. */
  unplaced: PlayerId[]
  /** How many people its teams hold. */
  placed: number
}

export function checkDraft(teams: readonly BoardTeam[], present: readonly PlayerId[]): DraftCheck {
  const placed = new Set(teams.flatMap((team) => squadOf(team.lineup)))
  const here = new Set(present)
  return {
    gone: [...placed].filter((id) => !here.has(id)),
    unplaced: present.filter((id) => !placed.has(id)),
    placed: placed.size,
  }
}

/** A draft's teams as they would become the day's: without who is not present. */
export function draftForDay(teams: readonly BoardTeam[], gone: readonly PlayerId[]): BoardTeam[] {
  if (gone.length === 0) return [...teams]
  const leaving = new Set(gone)
  return teams.map((team) => ({
    ...team,
    lineup: withoutPlayers(team.lineup, leaving),
    cardOrder: team.cardOrder.filter((id) => !leaving.has(id)),
  }))
}

/**
 * Why a draft cannot become a championship's teams, or `undefined` when it
 * can. Games already played never change (each kept who played when it
 * started), so rosters move freely; what a draft may not do is what
 * `changeCompetitionTeams` refuses: drop a team that may no longer leave
 * (it has played, or the first stage is under way: it withdraws by a ruling
 * instead), add a team once no team may join, change a
 * team's size, or bring someone new onto a roster after registration closed.
 */
export type DraftUseProblem =
  /** Teams that may not leave now (they have played, or the first stage is under way): only by withdrawing. */
  | { kind: 'stays'; teamIds: TeamId[] }
  | { kind: 'noNewTeams' }
  | { kind: 'size' }
  | { kind: 'tooManyTeams' }
  | { kind: TeamsProblem }

export function competitionDraftProblem(
  teams: readonly BoardTeam[],
  rules: {
    competition: Competition
    matches: readonly Match[]
    played: (match: Match) => boolean
    rulings: readonly Ruling[]
    firstStageComplete: boolean
    now: Instant
  },
): DraftUseProblem | undefined {
  const { competition } = rules
  const state = { firstStageComplete: rules.firstStageComplete, now: rules.now }
  const kept = new Set(teams.map((team) => team.id))
  const stays = competition.teams.filter(
    (team) =>
      !kept.has(team.id) &&
      !mayRemoveTeam(competition, rules.matches, team.id, rules.played, state),
  )
  if (stays.length > 0) return { kind: 'stays', teamIds: stays.map((team) => team.id) }
  const known = new Set(competition.teams.map((team) => team.id))
  if (teams.some((team) => !known.has(team.id)) && !mayAddTeams(competition, state)) {
    return { kind: 'noNewTeams' }
  }
  if (teams.length > maxCompetitionTeams) return { kind: 'tooManyTeams' }
  if (teams.some((team) => team.lineup.slots.length !== competition.playersPerTeam)) {
    return { kind: 'size' }
  }
  const problem = competitionTeamsProblem(teams, {
    competition,
    before: competition.teams,
    rulings: rules.rulings,
    now: rules.now,
  })
  return problem === undefined ? undefined : { kind: problem }
}
