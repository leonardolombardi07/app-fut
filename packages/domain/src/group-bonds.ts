import { pairBondsOf, type PairBond, type Tie } from './affinity'
import { type Membership } from './group'
import { type MatchId, type SessionId } from './ids'
import { type Match, type MatchEvent } from './match'
import { type Attendance, type Session } from './session'
import { type Vouch } from './trust'

/*
 * Who in a group has anything between them (data-loading.md section 15,
 * `groupBonds`): what the history shows (games on the same side, days both
 * came to), who brought whom, who vouched for whom, and, for organizers
 * only, what they declared. Finished days only, as `groupForm`: a day being
 * played adds its own rows on the screen that shows it.
 */

export type GroupBondsInput = {
  sessions: readonly Session[]
  matches: readonly Match[]
  matchEvents: readonly MatchEvent[]
  attendances: readonly Attendance[]
  memberships: readonly Pick<Membership, 'groupId' | 'playerId' | 'invitedBy'>[]
  vouches: readonly Vouch[]
  /** Already left empty for a reader without `ties.view`. */
  ties: readonly Tie[]
}

/** Every pair with anything between them, `a` before `b`, in id order. */
export function groupBondsOf(groupId: string, input: GroupBondsInput): PairBond[] {
  const finished = new Set<SessionId>(
    input.sessions.flatMap((session) =>
      session.groupId === groupId && session.status === 'finished' ? [session.id] : [],
    ),
  )
  const matches = input.matches.filter(
    (match) =>
      match.status === 'finished' &&
      match.context.kind === 'session' &&
      finished.has(match.context.sessionId),
  )
  const matchIds = new Set<MatchId>(matches.map((match) => match.id))
  const eventsByMatch = new Map<MatchId, MatchEvent[]>()
  for (const event of input.matchEvents) {
    if (!matchIds.has(event.matchId)) continue
    const list = eventsByMatch.get(event.matchId)
    if (list) list.push(event)
    else eventsByMatch.set(event.matchId, [event])
  }
  const bonds = pairBondsOf({
    ties: input.ties.filter((tie) => tie.groupId === groupId),
    memberships: input.memberships.filter((membership) => membership.groupId === groupId),
    vouches: input.vouches.filter((vouch) => vouch.groupId === groupId),
    matches,
    eventsByMatch,
    attendances: input.attendances.filter((attendance) => finished.has(attendance.sessionId)),
    finishedSessionIds: finished,
  })
  return [...bonds.values()].sort((x, y) => (x.a === y.a ? compare(x.b, y.b) : compare(x.a, y.a)))
}

function compare(x: string, y: string): number {
  return x < y ? -1 : x > y ? 1 : 0
}
