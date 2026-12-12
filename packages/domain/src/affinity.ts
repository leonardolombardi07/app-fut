import { z } from 'zod'
import { type Membership } from './group'
import { GroupId, PlayerId, type MatchId, type SessionId } from './ids'
import { participantsOf, type Match, type MatchEvent } from './match'
import { type Attendance } from './session'
import { type Vouch } from './trust'

/*
 * Who knows and likes whom. It is hard to put a number on friendship, so this
 * gives evidence to the organizer: what they declared themselves, and what the
 * history already shows.
 */

/** What an organizer says about two people. Only organizers see it. */
export const Tie = z.object({
  groupId: GroupId,
  /** In id order, so a pair has one row. */
  a: PlayerId,
  b: PlayerId,
  kind: z.enum(['together', 'apart']),
})
export type Tie = z.infer<typeof Tie>

/**
 * What an organizer can say about a pair: three levels, not a score
 * (architecture.md, "Affinity is three levels"). `none` is nothing said.
 */
export type TieChoice = Tie['kind'] | 'none'

/** The levels in the order they are offered everywhere: apart, nothing said, together. */
export const tieChoices = ['apart', 'none', 'together'] as const satisfies readonly TieChoice[]

export function pairKey(a: PlayerId, b: PlayerId): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`
}

export function tieKey(tie: Pick<Tie, 'groupId' | 'a' | 'b'>): string {
  return `${tie.groupId}:${pairKey(tie.a, tie.b)}`
}

export type Bond = {
  tie: Tie['kind'] | undefined
  /** One brought the other into the group. */
  invited: boolean
  vouched: boolean
  /** Matches on the same side. */
  teammateMatches: number
  /**
   * Finished sessions both were at (answered and not absent, or played): the
   * only evidence in groups that record nothing.
   */
  sessionsTogether: number
}

export type Bonds = ReadonlyMap<string, Bond>

const noBond: Bond = {
  tie: undefined,
  invited: false,
  vouched: false,
  teammateMatches: 0,
  sessionsTogether: 0,
}

export function bondOf(bonds: Bonds, a: PlayerId, b: PlayerId): Bond {
  return bonds.get(pairKey(a, b)) ?? noBond
}

const teammatesToKnow = 3
const sessionsToKnow = 4

/** Whether two people probably know each other. */
export function knowEachOther(bond: Bond): boolean {
  return (
    bond.tie === 'together' ||
    bond.invited ||
    bond.vouched ||
    bond.teammateMatches >= teammatesToKnow ||
    bond.sessionsTogether >= sessionsToKnow
  )
}

/** How much two people would want to share a team, from 0 to 1. */
export function closenessOf(bond: Bond): number {
  if (bond.tie === 'apart') return 0
  if (bond.tie === 'together') return 1
  if (bond.invited) return 0.8
  if (bond.vouched) return 0.6
  /* Kept small: repeating who played together is how cliques form. */
  return bond.teammateMatches >= teammatesToKnow ? 0.05 : 0
}

export type BondsInput = {
  ties: readonly Tie[]
  memberships: readonly Pick<Membership, 'playerId' | 'invitedBy'>[]
  vouches: readonly Pick<Vouch, 'playerId' | 'voucherId'>[]
  matches: readonly Match[]
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>
  attendances: readonly Attendance[]
  finishedSessionIds: ReadonlySet<SessionId>
}

/** A pair's bond with its two people, `a` before `b` in id order. */
export type PairBond = Bond & { a: PlayerId; b: PlayerId }

export function computeBonds(input: BondsInput): Bonds {
  return pairBondsOf(input)
}

/** The bonds with the pair each is about, by `pairKey`. */
export function pairBondsOf(input: BondsInput): Map<string, PairBond> {
  const bonds = new Map<string, PairBond>()
  function edit(a: PlayerId, b: PlayerId, change: (bond: Bond) => void): void {
    if (a === b) return
    const key = pairKey(a, b)
    let bond = bonds.get(key)
    if (!bond) {
      bond = a < b ? { ...noBond, a, b } : { ...noBond, a: b, b: a }
      bonds.set(key, bond)
    }
    change(bond)
  }
  function everyPair(ids: readonly PlayerId[], change: (bond: Bond) => void): void {
    ids.forEach((a, index) => {
      for (const b of ids.slice(index + 1)) edit(a, b, change)
    })
  }

  for (const tie of input.ties) edit(tie.a, tie.b, (bond) => (bond.tie = tie.kind))
  for (const { playerId, invitedBy } of input.memberships) {
    if (invitedBy !== undefined) edit(playerId, invitedBy, (bond) => (bond.invited = true))
  }
  for (const vouch of input.vouches) {
    edit(vouch.playerId, vouch.voucherId, (bond) => (bond.vouched = true))
  }
  /*
   * Who was at a finished day, once each: whoever said they were coming and
   * was not marked absent, and whoever played one of its finished games,
   * answered or not. The same rule a review's "played together" checks.
   */
  const turnedUp = new Map<SessionId, Set<PlayerId>>()
  function there(sessionId: SessionId, playerId: PlayerId): void {
    if (!input.finishedSessionIds.has(sessionId)) return
    const ids = turnedUp.get(sessionId)
    if (ids) ids.add(playerId)
    else turnedUp.set(sessionId, new Set([playerId]))
  }
  for (const match of input.matches) {
    if (match.status !== 'finished') continue
    const played = participantsOf(match, input.eventsByMatch.get(match.id) ?? [])
    everyPair(played.home, (bond) => (bond.teammateMatches += 1))
    everyPair(played.away, (bond) => (bond.teammateMatches += 1))
    if (match.context.kind !== 'session') continue
    for (const playerId of [...played.home, ...played.away])
      there(match.context.sessionId, playerId)
  }
  for (const { sessionId, playerId, answer, present } of input.attendances) {
    if (answer === 'in' && present !== false) there(sessionId, playerId)
  }
  for (const ids of turnedUp.values()) {
    everyPair([...ids], (bond) => (bond.sessionsTogether += 1))
  }
  return bonds
}

/** The people of a team who probably know nobody else in it. */
export function withoutAcquaintance(bonds: Bonds, team: readonly PlayerId[]): PlayerId[] {
  if (team.length < 2) return []
  return team.filter(
    (id) => !team.some((other) => other !== id && knowEachOther(bondOf(bonds, id, other))),
  )
}
