import {
  currentTallies,
  rosterOf,
  scoringEvents,
  summarizeDay,
  type Competition,
  type GroupId,
  type Match,
  type Session,
  type Venue,
} from '@repo/domain'
import { useMemo } from 'react'
import {
  groupEventsByMatch,
  now,
  useAttendancesOfSessions,
  useMatchEvents,
  useRecentSource,
  useTallies,
  useVenues,
} from '@/lib/data'

/**
 * Where a pelada or a championship stands from today: being played, still to
 * come, or done. One rule for the group's home and the rail's cards, so the
 * two never disagree about what is on.
 */
export type Phase = 'ongoing' | 'upcoming' | 'history'

/**
 * How long after its start a pelada still counts as today's. Past it, a day
 * that was never closed is history (the home asks for it to be recorded).
 */
export const sessionGrace = 3 * 60 * 60 * 1000

/** A cancelled day is nowhere: it was never played and is not coming. */
export function sessionPhase(session: Session, at: number): Phase | undefined {
  switch (session.status) {
    case 'cancelled':
      return undefined
    case 'finished':
      return 'history'
    case 'live':
    case 'scheduled': {
      const start = Date.parse(session.startsAt)
      if (start < at - sessionGrace) return 'history'
      return session.status === 'live' || start <= at ? 'ongoing' : 'upcoming'
    }
  }
}

export type RecentSession = { kind: 'session'; phase: Phase; at: string; session: Session }

/**
 * A championship has no date of its own: its time is its games'. `next` is
 * the next game still to play, `last` the latest game played; either is
 * absent when no game says so (never invented). A game left unplayed past
 * its date is neither.
 */
export type RecentCompetition = {
  kind: 'competition'
  phase: Phase
  /** What it sorts by: the next game while it runs, the last one once over. */
  at: string | undefined
  next: string | undefined
  last: string | undefined
  competition: Competition
  played: number
  total: number
}

export type RecentItem = RecentSession | RecentCompetition

/** When a game was played: when it started, or failing that when it was set for. */
function dateOf(match: Match): string | undefined {
  return match.startedAt ?? match.scheduledAt ?? match.endedAt
}

/**
 * Running with a game played or under way: ongoing. Running with none: still
 * to come. Finished, once a champion is known: history.
 */
export function competitionOf(
  competition: Competition,
  matches: readonly Match[],
  at: number,
): RecentCompetition {
  const games = matches.filter(
    (match) =>
      match.context.kind === 'competition' &&
      match.context.competitionId === competition.id &&
      match.status !== 'discarded' &&
      match.context.shelved !== true,
  )
  const played = games.filter((match) => match.status === 'finished').length
  const started = games.some((match) => match.status === 'finished' || match.status === 'live')
  const phase: Phase =
    competition.status === 'finished' ? 'history' : started ? 'ongoing' : 'upcoming'
  const today = new Date(at).toISOString()
  const next = games
    .flatMap((match) =>
      match.status === 'scheduled' && match.scheduledAt !== undefined && match.scheduledAt >= today
        ? [match.scheduledAt]
        : [],
    )
    .sort()[0]
  const last = games
    .flatMap((match) => {
      const date = match.status === 'finished' ? dateOf(match) : undefined
      return date === undefined ? [] : [date]
    })
    .sort()
    .reverse()[0]
  return {
    kind: 'competition',
    phase,
    at: phase === 'history' ? last : (next ?? last),
    next: phase === 'history' ? undefined : next,
    last,
    competition,
    played,
    total: games.length,
  }
}

const phaseRank: Record<Phase, number> = { ongoing: 0, upcoming: 1, history: 2 }

/**
 * Ongoing first, then what comes soonest, then the most recent past. Items
 * with no date go last within their phase.
 */
export function byPhase(a: RecentItem, b: RecentItem): number {
  const rank = phaseRank[a.phase] - phaseRank[b.phase]
  if (rank !== 0) return rank
  if (a.at === undefined || b.at === undefined) {
    return a.at === b.at ? 0 : a.at === undefined ? 1 : -1
  }
  return a.phase === 'history' ? b.at.localeCompare(a.at) : a.at.localeCompare(b.at)
}

/** A home and a card show a few; each area's own screen has the rest. */
export const recentCount = 3

export function recentSessions(sessions: readonly Session[], at: number): RecentSession[] {
  return sessions
    .flatMap((session): RecentSession[] => {
      const phase = sessionPhase(session, at)
      return phase === undefined ? [] : [{ kind: 'session', phase, at: session.startsAt, session }]
    })
    .sort(byPhase)
}

/**
 * The group's peladas and championships as the home and the rail's cards
 * show them: one derivation from one source, so the two never disagree.
 * `ordered` is every pelada in order, for what the home picks beyond the
 * latest few (the last one played, the one never recorded).
 */
export type Recent =
  | { status: 'loading' }
  | {
      status: 'ready'
      ordered: readonly RecentSession[]
      sessions: readonly RecentSession[]
      competitions: readonly RecentCompetition[]
      /** Read once here for the facts of the rows, so they need no second query of their own. */
      matches: readonly Match[]
    }

export function useRecent(groupId: GroupId): Recent {
  const source = useRecentSource(groupId)
  return useMemo((): Recent => {
    if (!source.ready) return { status: 'loading' }
    const at = Date.parse(now())
    const ordered = recentSessions(source.sessions, at)
    return {
      status: 'ready',
      ordered,
      sessions: ordered.slice(0, recentCount),
      competitions: source.competitions
        .map((competition) => competitionOf(competition, source.matches, at))
        .sort(byPhase)
        .slice(0, recentCount),
      matches: source.matches,
    }
  }, [source])
}

/**
 * What a row says about a pelada beyond its date, each fact a way into the
 * pelada's own screen for it. A fact nobody recorded is absent, never 0.
 */
export type SessionFacts = {
  kind: 'session'
  venue: Venue | undefined
  /** Confirmed for a day still to come or under way; who was on the list, once played. */
  players: number
  capacity: number | undefined
  matches: number | undefined
  goals: number | undefined
}

export type CompetitionFacts = {
  kind: 'competition'
  teams: number
  goals: number | undefined
}

export type Facts = SessionFacts | CompetitionFacts

export function keyOf(item: RecentItem): string {
  return item.kind === 'session' ? item.session.id : item.competition.id
}

/**
 * The facts of every row shown, read in one go for the whole list: narrow
 * queries keyed to the shown peladas and games, never one per row.
 */
export function useFacts(
  items: readonly RecentItem[],
  matches: readonly Match[],
): ReadonlyMap<string, Facts> {
  const venues = useVenues()
  const sessionIds = useMemo(
    () => items.flatMap((item) => (item.kind === 'session' ? [item.session.id] : [])),
    [items],
  )
  const competitionIds = useMemo(
    () =>
      new Set(items.flatMap((item) => (item.kind === 'competition' ? [item.competition.id] : []))),
    [items],
  )
  const shownMatches = useMemo(() => {
    const sessions = new Set<string>(sessionIds)
    return matches.filter((match) =>
      match.context.kind === 'session'
        ? sessions.has(match.context.sessionId)
        : competitionIds.has(match.context.competitionId),
    )
  }, [matches, sessionIds, competitionIds])
  const matchIds = useMemo(() => shownMatches.map((match) => match.id), [shownMatches])
  const answers = useAttendancesOfSessions(sessionIds)
  const tallies = useTallies(sessionIds)
  const events = useMatchEvents(matchIds)
  return useMemo(() => {
    const eventsByMatch = groupEventsByMatch(events)
    const current = currentTallies(tallies)
    const facts = new Map<string, Facts>()
    for (const item of items) {
      if (item.kind === 'session') {
        const { session } = item
        const own = shownMatches.filter(
          (match) => match.context.kind === 'session' && match.context.sessionId === session.id,
        )
        const roster = rosterOf(
          session.capacity,
          answers.filter((answer) => answer.sessionId === session.id),
        )
        const day = summarizeDay(own, eventsByMatch, current.get(session.id))
        /* A day still to come has no matches or goals to speak of, not zero of them. */
        const logged = item.phase !== 'upcoming' && day.detail !== 'none'
        facts.set(session.id, {
          kind: 'session',
          venue: venues.find((venue) => venue.id === session.venueId),
          players: roster.confirmed.length,
          capacity: session.capacity,
          matches: logged && day.matches > 0 ? day.matches : undefined,
          goals: logged ? day.goals : undefined,
        })
      } else {
        const { competition } = item
        const counted = shownMatches.filter(
          (match) =>
            match.context.kind === 'competition' &&
            match.context.competitionId === competition.id &&
            match.context.shelved !== true &&
            (match.status === 'finished' || match.status === 'live'),
        )
        facts.set(competition.id, {
          kind: 'competition',
          teams: competition.teams.length,
          goals:
            counted.length === 0
              ? undefined
              : counted.reduce(
                  (sum, match) => sum + scoringEvents(eventsByMatch.get(match.id) ?? []).length,
                  0,
                ),
        })
      }
    }
    return facts
  }, [items, shownMatches, answers, tallies, events, venues])
}
