import {
  balances,
  computeRecords,
  currentTallies,
  accountFactsOf,
  networkCardOf,
  showUpHistory,
  trustProfileOf,
  untrackedGames,
  type MatchEvent,
  type MatchId,
  type PlayerId,
  type SessionId,
} from '@repo/domain'
import { type Facts } from '@repo/rules'
import { type Db } from './db'
import { linkedPerson, networkSubjectOf } from './person-player'

/**
 * The facts of `@repo/rules` answered from memory, over the store unwatched:
 * each is the code its helper ran before it asked by name (C22.8 part 2,
 * decision 15), so no answer changes. The scoped loader answers the same from
 * a narrow query (docs/design/notes/w25-handlers-move.md section 8, "Facts").
 */
export function memoryFacts(db: Db): Facts {
  return {
    trustProfile(groupId, player) {
      const sessions = db.rows('sessions').filter((session) => session.groupId === groupId)
      const sessionIds = new Set<SessionId>(sessions.map((session) => session.id))
      const matches = db
        .rows('matches')
        .filter(
          (match) => match.context.kind === 'session' && sessionIds.has(match.context.sessionId),
        )
      const matchIds = new Set(matches.map((match) => match.id))
      const eventsByMatch = new Map<MatchId, MatchEvent[]>()
      for (const event of db.rows('matchEvents')) {
        if (!matchIds.has(event.matchId)) continue
        eventsByMatch.set(event.matchId, [...(eventsByMatch.get(event.matchId) ?? []), event])
      }
      const tallies = currentTallies(
        db.rows('tallies').filter((row) => sessionIds.has(row.sessionId)),
      )
      const finished = new Set(
        sessions.filter((session) => session.status === 'finished').map((session) => session.id),
      )
      return trustProfileOf({
        account: accountFactsOf(linkedPerson(db, player)),
        vouched: db
          .rows('vouches')
          .some((vouch) => vouch.groupId === groupId && vouch.playerId === player.id),
        games:
          (computeRecords(matches, eventsByMatch, { tallies }).get(player.id)?.games ?? 0) +
          untrackedGames(player.id, db.rows('attendances'), finished, matches),
        history: showUpHistory(player.id, db.rows('attendances'), finished),
        balance:
          balances(db.rows('ledger').filter((entry) => entry.groupId === groupId)).get(player.id) ??
          0,
      })
    },
    attendees(groupId) {
      const days = new Set(
        db
          .rows('sessions')
          .filter((session) => session.groupId === groupId)
          .map((session) => session.id),
      )
      const there = new Set<PlayerId>()
      for (const row of db.rows('attendances')) {
        if (days.has(row.sessionId)) there.add(row.playerId)
      }
      return there
    },
    networkCard(id, at) {
      const subject = networkSubjectOf(db, id)
      if (subject === undefined) return { kind: 'unknown' }
      /* Their own rows only: the card reads no one else's, so the answer is the same as over every row. */
      const attendances = db.rows('attendances').filter((row) => subject.ids.has(row.playerId))
      const days = new Set<string>(attendances.map((row) => row.sessionId))
      const card = networkCardOf(
        subject.player,
        subject.account,
        {
          attendances,
          sessions: db.rows('sessions').filter((row) => days.has(row.id)),
          vouches: db.rows('vouches').filter((row) => subject.ids.has(row.playerId)),
        },
        at,
        subject.ids,
      )
      return card === undefined ? { kind: 'minor' } : { kind: 'card', card }
    },
  }
}
