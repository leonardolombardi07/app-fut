import {
  SessionId,
  TeamId,
  reverseChanges,
  sameKeepers,
  teamChanges,
  type BoardTeam,
  type KeepersChange,
  type PlayerId,
  type Session,
  type TeamChange,
} from '@repo/domain'
import { newId } from './clock'
import { puts, removes, sendWaiting } from './send-waiting'
import { rowNow } from './subjects/rows'
import { showRemoved, type RemovedLabel } from './toast-store'

/* A session's teams: optimistic and compare-and-set (architecture.md 9, 19). */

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

/** The session with its shared goalkeepers as the handler writes them. */
function withKeepers(session: Session, keepers: readonly PlayerId[]): Session {
  const next: Session = { ...session, keepers: [...keepers] }
  if (keepers.length === 0) delete next.keepers
  return next
}

/** Resolves to whether the API took them. */
function applyTeamChanges(
  sessionId: SessionId,
  changes: readonly TeamChange[],
  keepers?: KeepersChange,
): Promise<boolean> {
  if (changes.length === 0 && keepers === undefined) return Promise.resolve(true)
  /* Put whole: a field taken off, such as its colours, must go. */
  const rows = changes.flatMap(({ teamId, after }) =>
    after === null ? removes('teams', teamId) : puts('teams', { ...after, sessionId }),
  )
  const session = keepers && rowNow('sessions', sessionId)
  if (keepers && session) rows.push(...puts('sessions', withKeepers(session, keepers.after)))
  return sendWaiting(
    'changeTeams',
    { sessionId, changes: [...changes], ...(keepers === undefined ? {} : { keepers }) },
    rows,
  ).saved
}

/** A change of the shared goalkeepers, or none when the list stays as it was. */
export function keepersChange(
  before: readonly PlayerId[],
  after: readonly PlayerId[] | undefined,
): KeepersChange | undefined {
  if (after === undefined || sameKeepers(before, after)) return undefined
  return { before: [...before], after: [...after] }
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
  /** The day's shared goalkeepers as seen and as they become; absent, they stay. */
  keepers?: { before: readonly PlayerId[]; after: readonly PlayerId[] }
}): Promise<boolean> {
  const sessionId = SessionId.parse(input.sessionId)
  const changes = teamChanges(input.before.map(boardTeam), input.after.map(boardTeam))
  const keepers = input.keepers && keepersChange(input.keepers.before, input.keepers.after)
  if (changes.length === 0 && keepers === undefined) return Promise.resolve(true)
  const saved = applyTeamChanges(sessionId, changes, keepers)
  const { removed } = input
  if (removed !== undefined) {
    const back = keepers && { before: keepers.after, after: keepers.before }
    void saved.then((applied) => {
      if (applied) {
        showRemoved(removed, () => applyTeamChanges(sessionId, reverseChanges(changes), back))
      }
    })
  }
  return saved
}
