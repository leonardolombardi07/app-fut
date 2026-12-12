import { type MatchId, type PlayerId, type SessionId } from './ids'
import { balances, type LedgerEntry } from './ledger'
import { type Match, type MatchEvent } from './match'
import { type AccountFacts } from './person'
import { currentTallies, type Attendance, type Session, type SessionTally } from './session'
import { computeRecords, showUpHistory, trustProfileOf, untrackedGames } from './stats'
import { type TrustProfile, type Vouch } from './trust'

/*
 * The facts an entry policy asks about each of some players of a group
 * (data-loading.md section 15, `trustProfile`), over the group's finished
 * days: a day being played counts once it is finished. Whether someone owes
 * the caixa is said only where the caixa shows the viewer their balance.
 */

export type TrustProfileView = Omit<TrustProfile, 'hasDebt'> & {
  playerId: PlayerId
  /** Absent where the caixa does not show the viewer this player's balance. */
  hasDebt?: boolean
}

export type GroupTrustInput = {
  sessions: readonly Session[]
  matches: readonly Match[]
  matchEvents: readonly MatchEvent[]
  tallies: readonly SessionTally[]
  attendances: readonly Attendance[]
  vouches: readonly Vouch[]
  ledger: readonly LedgerEntry[]
}

/** One profile per player asked, in the order asked; `players` are those the group holds, shown. */
/**
 * The days a group's trust profiles count: its finished ones. The answer
 * names them, so a device counts the rest itself, never a day twice or none
 * while an older answer is still on screen.
 */
export function trustDaysOf(
  groupId: string,
  sessions: readonly Pick<Session, 'id' | 'groupId' | 'status'>[],
): SessionId[] {
  return sessions.flatMap((session) =>
    session.groupId === groupId && session.status === 'finished' ? [session.id] : [],
  )
}

export function groupTrustOf(
  groupId: string,
  /** Each with their Person's account facts (`accountFactsOf`). */
  players: readonly { id: PlayerId; account: AccountFacts }[],
  input: GroupTrustInput,
  /** Whether the caixa shows the viewer this player's balance. */
  seesBalance: (playerId: PlayerId) => boolean,
): TrustProfileView[] {
  const finished = new Set<SessionId>(trustDaysOf(groupId, input.sessions))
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
  const tallies = currentTallies(input.tallies.filter((tally) => finished.has(tally.sessionId)))
  const records = computeRecords(matches, eventsByMatch, { tallies })
  const attendances = input.attendances.filter((row) => finished.has(row.sessionId))
  const owed = balances(input.ledger.filter((entry) => entry.groupId === groupId))
  const vouched = new Set<PlayerId>(
    input.vouches.flatMap((vouch) => (vouch.groupId === groupId ? [vouch.playerId] : [])),
  )
  return players.map((player) => {
    const { hasDebt, ...profile } = trustProfileOf({
      account: player.account,
      vouched: vouched.has(player.id),
      games:
        (records.get(player.id)?.games ?? 0) +
        untrackedGames(player.id, attendances, finished, matches),
      history: showUpHistory(player.id, attendances, finished),
      balance: owed.get(player.id) ?? 0,
    })
    return { playerId: player.id, ...profile, ...(seesBalance(player.id) ? { hasDebt } : {}) }
  })
}
