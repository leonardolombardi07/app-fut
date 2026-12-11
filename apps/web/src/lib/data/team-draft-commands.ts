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
import { currentPlayerIdIn } from './persona'
import { reportStale, sendOptimistic } from './send'
import { boardTeam } from './team-commands'
import { showRemoved, type RemovedLabel } from './toast-store'

/*
 * Team management, so optimistic (architecture.md section 18, "Team drafts"). Using a draft
 * is not here: it is an ordinary `editTeams` or `editCompetitionTeams`.
 */

function draftOf(draftId: TeamDraftId): TeamDraft | undefined {
  return collections().teamDrafts.get(draftId)
}

/**
 * Also how one is copied. Answers with its id at once, so the screen can open
 * it, or with `undefined` when the day already keeps as many as it may.
 */
function groupOfDraft(context: TeamDraftContext): string | null {
  const { sessions, competitions } = collections()
  const group =
    context.kind === 'session'
      ? sessions.get(context.sessionId)?.groupId
      : competitions.get(context.competitionId)?.groupId
  return group ?? null
}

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
    /* Who the server records: the viewer's Player in the day's or championship's group. */
    createdBy: currentPlayerIdIn(groupOfDraft(context)),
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

/** An empty name takes it back to its number. */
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

/** On one tap. It loses real work, so the toast offers to put it back, as it was. */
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
