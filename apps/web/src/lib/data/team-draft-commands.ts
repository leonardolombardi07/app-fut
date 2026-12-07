import {
  TeamDraftContext,
  TeamDraftId,
  sameDraftContext,
  TeamDraftName,
  draftTeamsAfter,
  maxTeamDrafts,
  namedDraft,
  nextDraftNumber,
  reverseChanges,
  teamChanges,
  type BoardTeam,
  type TeamChange,
  type TeamDraft,
} from '@repo/domain'
import { newId, now } from './clock'
import { collections } from './collections'
import { currentPlayerId } from './persona'
import { reportStale, sendOptimistic } from './send'
import { boardTeam } from './team-commands'
import { showRemoved, type RemovedLabel } from './toast-store'

/*
 * Drafts of a day's or a championship's teams (design/day-teams.md section
 * 7). Team management, so they are live: each change is on screen at once,
 * then sent, and never refetched on success. Using a draft is not here: it is
 * an ordinary `editTeams` or `editCompetitionTeams`.
 */

function draftOf(draftId: TeamDraftId): TeamDraft | undefined {
  return collections().teamDrafts.get(draftId)
}

/**
 * A new draft holding these teams, which may be none; also how one is copied.
 * Optimistic: answers with its id at once, so the screen can open it, or
 * with `undefined` when the day already keeps as many as it may.
 */
export function createTeamDraft(input: {
  context: TeamDraftContext
  teams: readonly BoardTeam[]
  name?: string
}): TeamDraftId | undefined {
  const context = TeamDraftContext.parse(input.context)
  const { teamDrafts } = collections()
  const others = teamDrafts.toArray.filter((draft) => sameDraftContext(draft.context, context))
  if (others.length >= maxTeamDrafts) return undefined
  const name = TeamDraftName.safeParse(input.name)
  const draft: TeamDraft = {
    id: TeamDraftId.parse(newId()),
    context,
    number: nextDraftNumber(others),
    ...(name.success ? { name: name.data } : {}),
    teams:
      draftTeamsAfter(
        [],
        input.teams.map((team) => ({ teamId: team.id, before: null, after: boardTeam(team) })),
      ) ?? [],
    createdBy: currentPlayerId(),
    createdAt: now(),
  }
  const body = {
    draftId: draft.id,
    number: draft.number,
    ...(draft.name === undefined ? {} : { name: draft.name }),
    teams: draft.teams,
    at: draft.createdAt,
  }
  function insert() {
    return teamDrafts.utils.writeInsert(draft)
  }
  void (
    context.kind === 'session'
      ? sendOptimistic('createTeamDraft', { ...body, sessionId: context.sessionId }, insert)
      : sendOptimistic(
          'createCompetitionTeamDraft',
          { ...body, competitionId: context.competitionId },
          insert,
        )
  ).saved
  return draft.id
}

/** Apply changes to a draft's teams, on screen first. Resolves to whether the API took them. */
function applyDraftChanges(draftId: TeamDraftId, changes: readonly TeamChange[]): Promise<boolean> {
  const draft = draftOf(draftId)
  const teams = draft && draftTeamsAfter(draft.teams, changes)
  /* Deleted meanwhile, or no longer what the person saw: nothing is sent. */
  if (draft === undefined || teams === undefined) return Promise.resolve(reportStale())
  return sendOptimistic('changeTeamDraft', { draftId, changes: [...changes] }, () =>
    collections().teamDrafts.utils.writeUpsert({ ...draft, teams }),
  ).saved
}

/**
 * Edit a draft's teams as `editTeams` edits the day's: optimistic and
 * compare-and-set, with the same "Desfazer" for a team deleted on one tap.
 */
export function editTeamDraft(input: {
  draftId: string
  before: readonly BoardTeam[]
  after: readonly BoardTeam[]
  removed?: RemovedLabel
}): Promise<boolean> {
  const draftId = TeamDraftId.parse(input.draftId)
  const changes = teamChanges(input.before.map(boardTeam), input.after.map(boardTeam))
  if (changes.length === 0) return Promise.resolve(true)
  const saved = applyDraftChanges(draftId, changes)
  const { removed } = input
  if (removed !== undefined) {
    void saved.then((applied) => {
      if (applied) showRemoved(removed, () => applyDraftChanges(draftId, reverseChanges(changes)))
    })
  }
  return saved
}

/** Name a draft. An empty name takes it back to its number. */
export function renameTeamDraft(input: { draftId: string; name: string }): Promise<boolean> {
  const draft = draftOf(TeamDraftId.parse(input.draftId))
  if (draft === undefined) return Promise.resolve(reportStale())
  const parsed = TeamDraftName.safeParse(input.name)
  const name = parsed.success ? parsed.data : null
  if ((draft.name ?? null) === name) return Promise.resolve(true)
  return sendOptimistic('renameTeamDraft', { draftId: draft.id, name }, () =>
    collections().teamDrafts.utils.writeUpsert(namedDraft(draft, name)),
  ).saved
}

/**
 * Delete a draft on one tap. It loses real work, so the toast offers to put
 * it back for a few seconds, as it was.
 */
export function removeTeamDraft(input: {
  draftId: string
  removed: RemovedLabel
}): Promise<boolean> {
  const draft = draftOf(TeamDraftId.parse(input.draftId))
  if (draft === undefined) return Promise.resolve(true)
  const { teamDrafts } = collections()
  const saved = sendOptimistic('removeTeamDraft', { draftId: draft.id }, () =>
    teamDrafts.utils.writeDelete(draft.id),
  ).saved
  void saved.then((applied) => {
    if (!applied) return
    showRemoved(
      input.removed,
      () =>
        sendOptimistic('restoreTeamDraft', { draftId: draft.id }, () => {
          if (!teamDrafts.has(draft.id)) void teamDrafts.utils.writeInsert(draft)
        }).saved,
    )
  })
  return saved
}
