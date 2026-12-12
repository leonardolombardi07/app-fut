import { pairBondsOf, pairKey, type Bond, type Bonds, type PairBond, type Tie } from './affinity'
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

/**
 * Every pair with anything between them, `a` before `b`, in id order, and
 * the days counted: a screen adds the others, tonight's, on the device.
 */
export function groupBondsOf(
  groupId: string,
  input: GroupBondsInput,
): { pairs: PairBond[]; sessionIds: SessionId[] } {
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
  return {
    pairs: [...bonds.values()].sort((x, y) =>
      x.a === y.a ? compare(x.b, y.b) : compare(x.a, y.a),
    ),
    sessionIds: [...finished].sort(compare),
  }
}

function compare(x: string, y: string): number {
  return x < y ? -1 : x > y ? 1 : 0
}

/** A served pair, as `groupBonds` answers it. */
export type ServedPair = Omit<PairBond, 'tie'> & { tie?: Tie['kind'] | undefined }

/** What the days an answer has not counted add: their finished games, and presence once over. */
export type OpenDays = {
  matches: readonly Match[]
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>
  attendances: readonly Attendance[]
  /** Those of the open days that are over: a day finished since the answer. */
  finishedSessionIds: ReadonlySet<SessionId>
}

const noTies: Bond = {
  tie: undefined,
  invited: false,
  vouched: false,
  teammateMatches: 0,
  sessionsTogether: 0,
}

function bare(bond: Bond): boolean {
  return (
    bond.tie === undefined &&
    !bond.invited &&
    !bond.vouched &&
    bond.teammateMatches === 0 &&
    bond.sessionsTogether === 0
  )
}

/**
 * The bonds a screen shows: the served pairs of the counted days, what the
 * other days add, and the group's ties as they stand for a reader who sees
 * them (`undefined` leaves every tie out, the served ones too). A pair left
 * with nothing between them is not there, as on the server.
 */
export function bondsWithOpenDays(
  served: readonly ServedPair[],
  open: OpenDays,
  ties: readonly Pick<Tie, 'a' | 'b' | 'kind'>[] | undefined,
): Bonds {
  const bonds = new Map<string, Bond>()
  for (const pair of served) {
    bonds.set(pairKey(pair.a, pair.b), {
      tie: undefined,
      invited: pair.invited,
      vouched: pair.vouched,
      teammateMatches: pair.teammateMatches,
      sessionsTogether: pair.sessionsTogether,
    })
  }
  const added = pairBondsOf({
    ties: [],
    memberships: [],
    vouches: [],
    matches: open.matches,
    eventsByMatch: open.eventsByMatch,
    attendances: open.attendances,
    finishedSessionIds: open.finishedSessionIds,
  })
  for (const [key, more] of added) {
    const bond = bonds.get(key)
    if (bond) {
      bond.teammateMatches += more.teammateMatches
      bond.sessionsTogether += more.sessionsTogether
    } else {
      bonds.set(key, {
        ...noTies,
        teammateMatches: more.teammateMatches,
        sessionsTogether: more.sessionsTogether,
      })
    }
  }
  for (const tie of ties ?? []) {
    const key = pairKey(tie.a, tie.b)
    const bond = bonds.get(key)
    if (bond) bond.tie = tie.kind
    else bonds.set(key, { ...noTies, tie: tie.kind })
  }
  for (const [key, bond] of bonds) if (bare(bond)) bonds.delete(key)
  return bonds
}
