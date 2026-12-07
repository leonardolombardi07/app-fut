import {
  SessionId,
  TeamId,
  reverseChanges,
  teamChanges,
  type BoardTeam,
  type TeamChange,
} from '@repo/domain'
import { newId } from './clock'
import { collections } from './collections'
import { sendOptimistic } from './send'
import { showRemoved, type RemovedLabel } from './toast-store'

/* A session's teams: optimistic and compare-and-set (architecture.md 9, 19). */

/** A new id for a team being put together on screen. */
export function newTeamId(): TeamId {
  return TeamId.parse(newId())
}

/** A stored team without the session it belongs to. */
export function boardTeam({
  id,
  name,
  colours,
  avatar,
  lineup,
  order,
  cardOrder,
  formations,
  reinforcements,
}: BoardTeam): BoardTeam {
  return {
    id,
    ...(name === undefined ? {} : { name }),
    ...(colours === undefined ? {} : { colours }),
    ...(avatar === undefined ? {} : { avatar }),
    lineup,
    order,
    cardOrder,
    ...(formations === undefined ? {} : { formations }),
    /* Kept only while they are in the team: a re-mix drops the mark with the player. */
    ...(reinforcements === undefined ? {} : { reinforcements }),
  }
}

/** A session's teams as they are stored now, in board order. */
export function currentTeams(sessionId: SessionId): BoardTeam[] {
  return collections()
    .teams.toArray.filter((team) => team.sessionId === sessionId)
    .map(boardTeam)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
}

/** Apply changes, on screen first. Resolves to whether the API took them. */
export function applyTeamChanges(
  sessionId: SessionId,
  changes: readonly TeamChange[],
): Promise<boolean> {
  if (changes.length === 0) return Promise.resolve(true)
  return sendOptimistic('changeTeams', { sessionId, changes: [...changes] }, () => {
    const { teams } = collections()
    for (const { teamId, after } of changes) {
      const exists = teams.has(teamId)
      if (after === null) {
        if (exists) void teams.utils.writeDelete(teamId)
      } else if (exists) {
        /* Upserted whole: a field taken off, such as its colours, must go. */
        void teams.utils.writeUpsert({ ...after, sessionId })
      } else {
        void teams.utils.writeInsert({ ...after, sessionId })
      }
    }
  }).saved
}

/**
 * `before` is the board as the person saw it: the edit is refused, not merged,
 * if someone changed those teams meanwhile. `removed` is for an edit that
 * deletes or empties a team on one tap: the toast puts it back with the same
 * edit backwards, itself compare-and-set.
 */
export function editTeams(input: {
  sessionId: string
  before: readonly BoardTeam[]
  after: readonly BoardTeam[]
  removed?: RemovedLabel
}): Promise<boolean> {
  const sessionId = SessionId.parse(input.sessionId)
  const changes = teamChanges(input.before.map(boardTeam), input.after.map(boardTeam))
  if (changes.length === 0) return Promise.resolve(true)
  const saved = applyTeamChanges(sessionId, changes)
  const { removed } = input
  if (removed !== undefined) {
    void saved.then((applied) => {
      if (applied) showRemoved(removed, () => applyTeamChanges(sessionId, reverseChanges(changes)))
    })
  }
  return saved
}
