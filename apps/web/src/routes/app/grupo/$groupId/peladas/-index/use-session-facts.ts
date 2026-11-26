import {
  currentTallies,
  pollWinner,
  rosterOf,
  summarizeDay,
  type Attendance,
  type DaySummary,
  type Match,
  type MatchEvent,
  type MatchId,
  type PlayerId,
  type Session,
  type SessionId,
  type SessionTally,
} from '@repo/domain'
import { useMemo } from 'react'
import {
  groupEventsByMatch,
  useAttendancesOfSessions,
  useMatchEvents,
  useMatches,
  usePollsOfSessions,
  useTallies,
  type GroupInsights,
} from '@/lib/data'
import { shownScore } from '../../../../-shared/skill/score-chip'

/** What a card says about one day, derived from its logs. */
export type SessionFacts = {
  /** Confirmed and not marked absent: who plays, or played. */
  players: readonly PlayerId[]
  /** Confirmed places, for a day still to be played. */
  confirmed: number
  /**
   * The average level of who plays, over those whose level is known. `null`
   * when nobody's is: a guess is never shown as a level.
   */
  level: number | null
  day: DaySummary
  /** The clear winner of the day's closed best-player poll. */
  mvp: PlayerId | null
}

function bySession<Row extends { sessionId: SessionId }>(
  rows: readonly Row[],
): Map<SessionId, Row[]> {
  const grouped = new Map<SessionId, Row[]>()
  for (const row of rows) {
    const list = grouped.get(row.sessionId)
    if (list) list.push(row)
    else grouped.set(row.sessionId, [row])
  }
  return grouped
}

function matchesBySession(matches: readonly Match[]): Map<SessionId, Match[]> {
  const grouped = new Map<SessionId, Match[]>()
  for (const match of matches) {
    if (match.context.kind !== 'session') continue
    const list = grouped.get(match.context.sessionId)
    if (list) list.push(match)
    else grouped.set(match.context.sessionId, [match])
  }
  return grouped
}

type Logs = {
  attendances: ReadonlyMap<SessionId, readonly Attendance[]>
  matches: ReadonlyMap<SessionId, readonly Match[]>
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>
  tallies: ReadonlyMap<SessionId, SessionTally>
}

/**
 * Facts for every session of a group, so a list can be searched, filtered
 * and sorted by them. Finished days come from the history the screen already
 * holds; only the few days not finished yet are queried here, narrowly.
 */
export function useSessionFacts(
  sessions: readonly Session[],
  insights: GroupInsights,
): ReadonlyMap<SessionId, SessionFacts> {
  const running = useMemo(
    () =>
      sessions.flatMap((session) =>
        session.status === 'scheduled' || session.status === 'live' ? [session.id] : [],
      ),
    [sessions],
  )
  const finished = useMemo(
    () => sessions.flatMap((session) => (session.status === 'finished' ? [session.id] : [])),
    [sessions],
  )
  const runningAttendances = useAttendancesOfSessions(running)
  const runningTallies = useTallies(running)
  const allMatches = useMatches()
  const runningMatches = useMemo(() => {
    const wanted = new Set(running)
    return allMatches.filter(
      (match) =>
        (match.status === 'live' || match.status === 'finished') &&
        match.context.kind === 'session' &&
        wanted.has(match.context.sessionId),
    )
  }, [allMatches, running])
  const runningMatchIds = useMemo(() => runningMatches.map((match) => match.id), [runningMatches])
  const runningEvents = useMatchEvents(runningMatchIds)
  const polls = usePollsOfSessions(finished)

  return useMemo(() => {
    const { history, ratings } = insights
    const past: Logs = {
      attendances: bySession(history.attendances),
      matches: matchesBySession(history.matches),
      eventsByMatch: history.eventsByMatch,
      tallies: history.tallies,
    }
    const now: Logs = {
      attendances: bySession(runningAttendances),
      matches: matchesBySession(runningMatches),
      eventsByMatch: groupEventsByMatch(runningEvents),
      tallies: currentTallies(runningTallies),
    }
    const winners = new Map<SessionId, PlayerId>()
    for (const poll of polls) {
      if (poll.kind !== 'bestPlayer') continue
      const winner = pollWinner(poll)
      if (winner !== null) winners.set(poll.sessionId, winner)
    }

    const facts = new Map<SessionId, SessionFacts>()
    for (const session of sessions) {
      const logs = session.status === 'finished' ? past : now
      const roster = rosterOf(session.capacity, logs.attendances.get(session.id) ?? [])
      const players = roster.confirmed
        .filter((attendance) => attendance.present !== false)
        .map((attendance) => attendance.playerId)
      let total = 0
      let known = 0
      for (const playerId of players) {
        const score = shownScore(ratings.get(playerId))
        if (score === null) continue
        total += score
        known += 1
      }
      facts.set(session.id, {
        players,
        confirmed: roster.confirmed.length,
        level: known === 0 ? null : total / known,
        day: summarizeDay(
          logs.matches.get(session.id) ?? [],
          logs.eventsByMatch,
          logs.tallies.get(session.id),
        ),
        mvp: winners.get(session.id) ?? null,
      })
    }
    return facts
  }, [sessions, insights, runningAttendances, runningMatches, runningEvents, runningTallies, polls])
}
