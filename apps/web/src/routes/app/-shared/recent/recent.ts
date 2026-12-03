import { type Competition, type GroupId, type Match, type Session } from '@repo/domain'
import { useMemo } from 'react'
import { now, useGroupCompetitions, useMatches, useSessions } from '@/lib/data'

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

/** The group's latest peladas, in the order the home and the Peladas card show them. */
export function useRecentSessions(groupId: GroupId): RecentSession[] {
  const sessions = useSessions(groupId)
  return useMemo(
    () => recentSessions(sessions, Date.parse(now())).slice(0, recentCount),
    [sessions],
  )
}

/** The group's latest championships, in the same order. */
export function useRecentCompetitions(groupId: GroupId): RecentCompetition[] {
  const competitions = useGroupCompetitions(groupId)
  const matches = useMatches()
  return useMemo(() => {
    const at = Date.parse(now())
    return competitions
      .map((competition) => competitionOf(competition, matches, at))
      .sort(byPhase)
      .slice(0, recentCount)
  }, [competitions, matches])
}
