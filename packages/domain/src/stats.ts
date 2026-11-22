import { type MatchId, type PlayerId, type SessionId, type TeamId } from './ids'
import { type Match, type MatchEvent, outcomeOf, scoreOf, tallyPlayers } from './match'
import { type Player } from './player'
import { type Attendance } from './session'
import { reliabilityOf, type TrustProfile } from './trust'

/** What one player did across a set of matches. */
export type PlayerRecord = {
  playerId: PlayerId
  games: number
  won: number
  drawn: number
  lost: number
  goals: number
  assists: number
  /** Distinct sessions with at least one match played. */
  sessions: number
}

function emptyRecord(playerId: PlayerId): PlayerRecord {
  return { playerId, games: 0, won: 0, drawn: 0, lost: 0, goals: 0, assists: 0, sessions: 0 }
}

/**
 * Results and stats per player from finished matches. `lineups` says who played
 * for each team; events without a scorer still count for the result.
 */
export function computeRecords(
  matches: readonly Match[],
  lineups: ReadonlyMap<TeamId, readonly PlayerId[]>,
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>,
): Map<PlayerId, PlayerRecord> {
  const records = new Map<PlayerId, PlayerRecord>()
  const sessionsOf = new Map<PlayerId, Set<SessionId>>()
  function recordOf(playerId: PlayerId): PlayerRecord {
    let record = records.get(playerId)
    if (!record) {
      record = emptyRecord(playerId)
      records.set(playerId, record)
    }
    return record
  }

  for (const match of matches) {
    if (match.status !== 'finished') continue
    const events = eventsByMatch.get(match.id) ?? []
    const outcome = outcomeOf(scoreOf(match, events))
    const sides = [
      { teamId: match.homeTeamId, won: outcome === 'home' },
      { teamId: match.awayTeamId, won: outcome === 'away' },
    ]
    for (const side of sides) {
      for (const playerId of lineups.get(side.teamId) ?? []) {
        const record = recordOf(playerId)
        record.games += 1
        if (outcome === 'draw') record.drawn += 1
        else if (side.won) record.won += 1
        else record.lost += 1
        if (match.context.kind === 'session') {
          let sessions = sessionsOf.get(playerId)
          if (!sessions) {
            sessions = new Set()
            sessionsOf.set(playerId, sessions)
          }
          sessions.add(match.context.sessionId)
        }
      }
    }
    for (const [playerId, tally] of tallyPlayers(events)) {
      const record = recordOf(playerId)
      record.goals += tally.goals
      record.assists += tally.assists
    }
  }
  for (const [playerId, sessions] of sessionsOf) recordOf(playerId).sessions = sessions.size
  return records
}

/** Show-up history of one player over finished sessions they said they would attend. */
export function showUpHistory(
  playerId: PlayerId,
  attendances: readonly Attendance[],
  finishedSessionIds: ReadonlySet<SessionId>,
): { showedUp: boolean }[] {
  return attendances
    .filter(
      (attendance) =>
        attendance.playerId === playerId &&
        attendance.answer === 'in' &&
        finishedSessionIds.has(attendance.sessionId),
    )
    .map((attendance) => ({ showedUp: attendance.present !== false }))
}

/** Assemble the facts an entry policy can ask about one person. */
export function trustProfileOf(input: {
  player: Pick<Player, 'account'>
  vouched: boolean
  games: number
  history: readonly { showedUp: boolean }[]
  balance: number
}): TrustProfile {
  return {
    phone: input.player.account.kind === 'claimed',
    identity: input.player.account.kind === 'claimed' && input.player.account.identityVerified,
    vouched: input.vouched,
    games: input.games,
    reliability: reliabilityOf(input.history),
    hasDebt: input.balance > 0,
  }
}
