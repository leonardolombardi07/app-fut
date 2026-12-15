import {
  currentTallies,
  fillOf,
  rosterOf,
  summarizeDay,
  type Competition,
  type GroupId,
  type QueryResult,
  type Session,
  type SessionId,
  type Venue,
} from '@repo/domain'
import { useMemo } from 'react'
import {
  daySubject,
  groupEventsByMatch,
  now,
  useAttendancesOfSessions,
  useGroupFactsKept,
  useMatches,
  useMatchEvents,
  useRecentSource,
  useTallies,
  useGroupVenues,
} from '@/lib/data'

type Served = QueryResult<'groupFacts'>
type ServedDay = Served['days'][number]
type ServedChampionship = Served['championships'][number]

/** One rule for the group's home and the rail's cards, so the two never disagree about what is on. */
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
 * A championship's time is its games'. `next` or `last` is absent when no
 * game says so (never invented). A game left unplayed past its date is
 * neither.
 */
export type RecentCompetition = {
  kind: 'competition'
  phase: Phase
  /** The next game while it runs, the last one once over. */
  at: string | undefined
  next: string | undefined
  last: string | undefined
  competition: Competition
  played: number
  total: number
}

export type RecentItem = RecentSession | RecentCompetition

/**
 * Running with a game played or under way: ongoing. Running with none: still
 * to come. Finished: history. The games are counted by the server
 * (`groupFacts`); which one is next is picked here, with the clock. One the
 * answer does not hold yet (created since) has no games to speak of.
 */
export function competitionOf(
  competition: Competition,
  served: ServedChampionship | undefined,
  at: number,
): RecentCompetition {
  const played = served?.played ?? 0
  const started = played > 0 || served?.live === true
  const phase: Phase =
    competition.status === 'finished' ? 'history' : started ? 'ongoing' : 'upcoming'
  const today = new Date(at).toISOString()
  const next = served?.scheduled.find((date) => date >= today)
  const last = served?.last
  return {
    kind: 'competition',
    phase,
    at: phase === 'history' ? last : (next ?? last),
    next: phase === 'history' ? undefined : next,
    last,
    competition,
    played,
    total: served?.games ?? 0,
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

/** What the server counted of the group's days and championships, as far as it was read. */
export type ServedFacts = {
  days: ReadonlyMap<SessionId, ServedDay>
  championships: ReadonlyMap<string, ServedChampionship>
}

/** `ordered` is every pelada in order, for what the home picks beyond the latest few. */
export type Recent =
  | { status: 'loading' }
  | {
      status: 'ready'
      ordered: readonly RecentSession[]
      sessions: readonly RecentSession[]
      competitions: readonly RecentCompetition[]
      /**
       * For the facts of the rows, so they need no second query of their own;
       * `undefined` when the question failed: the peladas count what they can
       * here, and the championships, whose phase needs their games, are not shown.
       */
      served: ServedFacts | undefined
    }

/** The open peladas in the order of the home and the rail, without their facts (`about-menu`). */
export function useOrderedSessions(groupId: GroupId): readonly RecentSession[] | undefined {
  const source = useRecentSource(groupId)
  return useMemo(
    () => (source.ready ? recentSessions(source.sessions, Date.parse(now())) : undefined),
    [source],
  )
}

export function useRecent(groupId: GroupId): Recent {
  const source = useRecentSource(groupId)
  const facts = useGroupFactsKept(groupId)
  return useMemo((): Recent => {
    if (!source.ready || facts.status === 'waiting') return { status: 'loading' }
    const at = Date.parse(now())
    /* The open days from the core, then the played ones the served facts brought, each once. */
    const open = new Set(source.sessions.map((session) => session.id))
    const played = facts.status === 'failed' ? [] : facts.days.map((day) => day.session)
    const ordered = recentSessions(
      [...source.sessions, ...played.filter((session) => !open.has(session.id))],
      at,
    )
    const served: ServedFacts | undefined =
      facts.status === 'failed'
        ? undefined
        : {
            days: new Map(facts.days.map((day) => [day.session.id, day])),
            championships: new Map(
              facts.championships.map((entry) => [entry.competitionId, entry]),
            ),
          }
    return {
      status: 'ready',
      ordered,
      sessions: ordered.slice(0, recentCount),
      competitions: source.competitions
        .map((competition) =>
          competitionOf(competition, served?.championships.get(competition.id), at),
        )
        .sort(byPhase)
        .slice(0, recentCount),
      served,
    }
  }, [source, facts])
}

/** A fact nobody recorded is absent, never 0. */
export type SessionFacts = {
  kind: 'session'
  venue: Venue | undefined
  /** Who is confirmed on the list, booked places included. */
  players: number
  /** Of `players`, booked through a call on top of the capacity (`fillOf`); 0 from an API before it. */
  booked: number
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
 * A finished day and a championship come counted by the server; only the
 * shown days it has not counted (still to be played, under way, or finished
 * since it was asked) are counted here, narrowly. Never one query per row.
 */
export function useFacts(
  groupId: GroupId,
  items: readonly RecentItem[],
  served: ServedFacts | undefined,
): ReadonlyMap<string, Facts> {
  const venues = useGroupVenues(groupId)
  const here = useMemo(
    () =>
      items.flatMap((item) =>
        item.kind === 'session' && served?.days.has(item.session.id) !== true
          ? [item.session.id]
          : [],
      ),
    [items, served],
  )
  const days = useMemo(() => here.map(daySubject), [here])
  const allMatches = useMatches(days)
  const shownMatches = useMemo(() => {
    const sessions = new Set<string>(here)
    return allMatches.filter(
      (match) => match.context.kind === 'session' && sessions.has(match.context.sessionId),
    )
  }, [allMatches, here])
  const matchIds = useMemo(() => shownMatches.map((match) => match.id), [shownMatches])
  const answers = useAttendancesOfSessions(here)
  const tallies = useTallies(here)
  const events = useMatchEvents(days, matchIds)
  return useMemo(() => {
    const eventsByMatch = groupEventsByMatch(events)
    const current = currentTallies(tallies)
    const facts = new Map<string, Facts>()
    for (const item of items) {
      if (item.kind === 'competition') {
        const { competition } = item
        facts.set(competition.id, {
          kind: 'competition',
          teams: competition.teams.length,
          goals: served?.championships.get(competition.id)?.goals,
        })
        continue
      }
      const { session } = item
      const day = served?.days.get(session.id)
      /* A day still to come has no matches or goals to speak of, not zero of them. */
      if (day !== undefined) {
        const logged = item.phase !== 'upcoming' && day.detail !== 'none'
        facts.set(session.id, {
          kind: 'session',
          venue: venues.find((venue) => venue.id === session.venueId),
          players: day.confirmed,
          booked: day.booked ?? 0,
          capacity: session.capacity,
          matches: logged && day.matches > 0 ? day.matches : undefined,
          goals: logged ? day.goals : undefined,
        })
        continue
      }
      const own = shownMatches.filter(
        (match) => match.context.kind === 'session' && match.context.sessionId === session.id,
      )
      const roster = rosterOf(
        session.capacity,
        answers.filter((answer) => answer.sessionId === session.id),
      )
      const summary = summarizeDay(own, eventsByMatch, current.get(session.id))
      const logged = item.phase !== 'upcoming' && summary.detail !== 'none'
      facts.set(session.id, {
        kind: 'session',
        venue: venues.find((venue) => venue.id === session.venueId),
        players: roster.confirmed.length,
        booked: fillOf(roster).booked,
        capacity: session.capacity,
        matches: logged && summary.matches > 0 ? summary.matches : undefined,
        goals: logged ? summary.goals : undefined,
      })
    }
    return facts
  }, [items, served, shownMatches, answers, tallies, events, venues])
}
