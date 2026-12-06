import { type RecentCompetition, type RecentSession } from '../../../-shared/recent/recent'

/** Which of the home's pair comes first. */
export type PairFirst = 'sessions' | 'competitions'

/**
 * When a block next has something, or last had: `now` for a pelada being
 * played, which nothing ahead can beat.
 */
type When =
  { kind: 'now' } | { kind: 'ahead'; at: string } | { kind: 'past'; at: string } | { kind: 'none' }

function whenOfSessions(ordered: readonly RecentSession[]): When {
  if (ordered.some((item) => item.phase === 'ongoing')) return { kind: 'now' }
  const ahead = ordered.find((item) => item.phase === 'upcoming')
  if (ahead !== undefined) return { kind: 'ahead', at: ahead.at }
  /* `ordered` puts the latest past first among what is history. */
  const past = ordered.find((item) => item.phase === 'history')
  return past === undefined ? { kind: 'none' } : { kind: 'past', at: past.at }
}

function whenOfCompetitions(competitions: readonly RecentCompetition[]): When {
  const ahead = competitions.flatMap((item) => (item.next === undefined ? [] : [item.next])).sort()
  const soonest = ahead[0]
  if (soonest !== undefined) return { kind: 'ahead', at: soonest }
  const past = competitions
    .flatMap((item) => (item.last === undefined ? [] : [item.last]))
    .sort()
    .reverse()
  const latest = past[0]
  return latest === undefined ? { kind: 'none' } : { kind: 'past', at: latest }
}

const rank: Record<When['kind'], number> = { now: 0, ahead: 1, past: 2, none: 3 }

/**
 * The group home's one ordering exception (AGENTS.md, "One experience in every
 * group"): of the peladas and the championships, the one with the nearest
 * date ahead comes first, else the one with the latest past date; peladas on
 * a tie, and when neither has a date. A date nobody knows never wins.
 */
export function pairFirst(
  sessions: readonly RecentSession[],
  competitions: readonly RecentCompetition[],
): PairFirst {
  const a = whenOfSessions(sessions)
  const b = whenOfCompetitions(competitions)
  if (rank[a.kind] !== rank[b.kind])
    return rank[a.kind] < rank[b.kind] ? 'sessions' : 'competitions'
  if (a.kind === 'ahead' && b.kind === 'ahead') return b.at < a.at ? 'competitions' : 'sessions'
  if (a.kind === 'past' && b.kind === 'past') return b.at > a.at ? 'competitions' : 'sessions'
  return 'sessions'
}
