import {
  currentTallies,
  fillOf,
  pollWinner,
  rosterOf,
  summarizeDay,
  type DayDetail,
  type QueryResult,
  type PlayerId,
  type Rating,
  type ScorerRow,
  type Session,
  type SessionId,
} from '@repo/domain'
import { useMemo } from 'react'
import {
  daySubject,
  groupEventsByMatch,
  type GroupFactsPages,
  useAttendancesOfSessions,
  useMatches,
  useMatchEvents,
  usePollsOfSessions,
  useTallies,
} from '@/lib/data'
import { shownScore } from '../../../-shared/skill/score-chip'

/** What a card and a list say of a day's games: the same for a served day and one counted here. */
export type DayFacts = {
  matches: number
  goals: number
  scorers: readonly ScorerRow[]
  detail: DayDetail
}

export type SessionFacts = {
  /** Confirmed and not marked absent: who plays, or played. */
  players: readonly PlayerId[]
  /** Confirmed places, for a day still to be played. */
  confirmed: number
  /** Of `confirmed`, booked through a call on top of the capacity (`fillOf`); 0 from an API before it. */
  booked: number
  /**
   * The average level of who plays, over those whose level is known. `null`
   * when nobody's is: a guess is never shown as a level.
   */
  level: number | null
  day: DayFacts
  /** The clear winner of the day's closed best-player poll. */
  mvp: PlayerId | null
}

type Served = QueryResult<'groupFacts'>['days'][number]

/**
 * The finished days the pages read should hold and do not: newer than the
 * oldest day read, or any once every page is read. Those finished since the
 * pages were asked, counted here until they are asked again.
 */
function unserved(
  sessions: readonly Session[],
  days: readonly Served[],
  hasMore: boolean,
): Set<SessionId> {
  const held = new Set(days.map((day) => day.session.id))
  const oldest = days.at(-1)?.session.startsAt
  const ids = new Set<SessionId>()
  for (const session of sessions) {
    if (session.status !== 'finished' || held.has(session.id)) continue
    if (!hasMore || oldest === undefined || session.startsAt > oldest) ids.add(session.id)
  }
  return ids
}

function levelOf(players: readonly PlayerId[], ratings: ReadonlyMap<PlayerId, Rating>) {
  let total = 0
  let known = 0
  for (const playerId of players) {
    const score = shownScore(ratings.get(playerId))
    if (score === null) continue
    total += score
    known += 1
  }
  return known === 0 ? null : total / known
}

/**
 * Finished days come from the served facts (`groupFacts`, the pages read so
 * far); only the days not finished yet, and any finished since the pages
 * were asked, are counted here, narrowly. A finished day older than the
 * pages read has none until its page is.
 */
export function useSessionFacts(
  sessions: readonly Session[],
  pages: GroupFactsPages,
  /** The group's ratings, for each day's level: read once by the screen (`useGroupForm`). */
  ratings: ReadonlyMap<PlayerId, Rating>,
): ReadonlyMap<SessionId, SessionFacts> {
  const { days, hasMore } = pages
  const here = useMemo(() => {
    const late = unserved(sessions, days, hasMore)
    return sessions.flatMap((session) =>
      session.status === 'scheduled' || session.status === 'live' || late.has(session.id)
        ? [session.id]
        : [],
    )
  }, [sessions, days, hasMore])
  const lateFinished = useMemo(() => {
    const ids = new Set(here)
    return sessions.flatMap((session) =>
      session.status === 'finished' && ids.has(session.id) ? [session.id] : [],
    )
  }, [sessions, here])
  const attendances = useAttendancesOfSessions(here)
  const tallies = useTallies(here)
  const held = useMemo(() => here.map(daySubject), [here])
  const allMatches = useMatches(held)
  const matches = useMemo(() => {
    const wanted = new Set(here)
    return allMatches.filter(
      (match) =>
        (match.status === 'live' || match.status === 'finished') &&
        match.context.kind === 'session' &&
        wanted.has(match.context.sessionId),
    )
  }, [allMatches, here])
  const matchIds = useMemo(() => matches.map((match) => match.id), [matches])
  const events = useMatchEvents(held, matchIds)
  const polls = usePollsOfSessions(lateFinished)

  return useMemo(() => {
    const served = new Map<SessionId, Served>(days.map((day) => [day.session.id, day]))
    const eventsByMatch = groupEventsByMatch(events)
    const standing = currentTallies(tallies)
    const winners = new Map<SessionId, PlayerId>()
    for (const poll of polls) {
      if (poll.kind !== 'bestPlayer') continue
      const winner = pollWinner(poll)
      if (winner !== null) winners.set(poll.sessionId, winner)
    }
    const counted = new Set(here)

    const facts = new Map<SessionId, SessionFacts>()
    for (const session of sessions) {
      const day = served.get(session.id)
      if (day !== undefined) {
        facts.set(session.id, {
          players: day.players,
          confirmed: day.confirmed,
          booked: day.booked ?? 0,
          level: levelOf(day.players, ratings),
          day: { matches: day.matches, goals: day.goals, scorers: day.scorers, detail: day.detail },
          mvp: day.mvp ?? null,
        })
        continue
      }
      if (!counted.has(session.id)) continue
      const roster = rosterOf(
        session.capacity,
        attendances.filter((attendance) => attendance.sessionId === session.id),
      )
      const players = roster.confirmed
        .filter((attendance) => attendance.present !== false)
        .map((attendance) => attendance.playerId)
      const summary = summarizeDay(
        matches.filter(
          (match) => match.context.kind === 'session' && match.context.sessionId === session.id,
        ),
        eventsByMatch,
        standing.get(session.id),
      )
      facts.set(session.id, {
        players,
        confirmed: roster.confirmed.length,
        booked: fillOf(roster).booked,
        level: levelOf(players, ratings),
        day: {
          matches: summary.matches,
          goals: summary.goals,
          scorers: summary.scorers,
          detail: summary.detail,
        },
        mvp: winners.get(session.id) ?? null,
      })
    }
    return facts
  }, [sessions, days, ratings, here, attendances, tallies, matches, events, polls])
}
