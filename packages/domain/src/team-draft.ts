import { z } from 'zod'
import { Instant, PlayerId, SessionId, TeamDraftId, type TeamId } from './ids'
import { squadOf, withoutPlayers } from './lineup'
import { BoardTeam, maxBoardTeams, sameBoardTeam, type TeamChange } from './session'

/*
 * A team draft (design/day-teams.md section 7): a free sketch of how a
 * pelada day's teams could be, kept until someone uses it or deletes it. It
 * is only teams. A match, a statistic and the next match never read it: it
 * becomes the teams of the day through the same command as any board edit.
 */

/** The most drafts one day keeps. */
export const maxTeamDrafts = 30

export const TeamDraftName = z.string().trim().min(1).max(40)
export type TeamDraftName = z.infer<typeof TeamDraftName>

export const TeamDraft = z.object({
  id: TeamDraftId,
  sessionId: SessionId,
  /** Its number among the day's drafts, given once: what it is called while it has no name. */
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
  const { id, sessionId, number, teams, createdBy, createdAt } = draft
  return {
    id,
    sessionId,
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
