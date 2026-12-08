import { type MatchEventId, type MatchId, type PlayerId, type TeamId } from './ids'
import {
  claimsOf,
  creditedGoals,
  goalLimitOf,
  inExtraTime,
  participantsOf,
  scoringEvents,
  scoringSideOf,
  type Match,
  type MatchEvent,
} from './match'
import { type Attendance, type SessionTally } from './session'

/*
 * The logging review (architecture.md, section 18): what an organizer could
 * complete or check about the data of a pelada or a championship, and a 0-100
 * score of how well it is logged. Every level of logging is valid, so a
 * detail nobody started is a suggestion, never a fault, and a day logged in
 * full at its own level reaches 100. Pure: it reads the log, never the clock.
 */

/**
 * How much an item matters. `danger`: the data contradicts itself. `warning`:
 * a detail the organizer started logging is missing somewhere. `info`: the
 * next level of detail, if they want it; it is never counted.
 */
export type ReviewSeverity = 'danger' | 'warning' | 'info'

/** Some lines of one match. */
export type MatchLines = { matchId: MatchId; eventIds: readonly MatchEventId[] }

/** One thing to complete or check, with what it is about. Words are the screen's. */
export type ReviewItem =
  | { kind: 'nothingLogged'; severity: 'warning' }
  /** Every confirmed answer still counts as present: nobody was marked absent. */
  | { kind: 'presenceUnchecked'; severity: 'info'; confirmed: number }
  /** Confirmed, counted as present, yet in no lineup of a day whose matches all have one. */
  | { kind: 'confirmedNotPlayed'; severity: 'warning'; playerIds: readonly PlayerId[] }
  | {
      kind: 'absentButPlayed'
      severity: 'danger'
      playerIds: readonly PlayerId[]
      matchIds: readonly MatchId[]
    }
  | { kind: 'goalsWithoutScorer'; severity: ReviewSeverity; matches: readonly MatchLines[] }
  | { kind: 'scorerNotOnSide'; severity: 'danger'; matches: readonly MatchLines[] }
  | { kind: 'pendingClaims'; severity: 'warning'; matches: readonly MatchLines[] }
  | { kind: 'goalsWithoutMinute'; severity: ReviewSeverity; matches: readonly MatchLines[] }
  | { kind: 'matchesWithoutLineups'; severity: ReviewSeverity; matchIds: readonly MatchId[] }
  /** Played to a number of goals, yet a side has more in normal time: a goal of another match? */
  | { kind: 'pastGoalLimit'; severity: 'warning'; matchIds: readonly MatchId[] }
  | { kind: 'tallyAboveMatches'; severity: 'warning'; missing: number }
  | { kind: 'tallyUnnamed'; severity: ReviewSeverity; goals: number }
  | { kind: 'logMatches'; severity: 'info' }

export type ReviewKind = ReviewItem['kind']

/** One part of the score: how much of it is there, and how much it weighs. */
export type ReviewPart = {
  part: 'result' | 'presence' | 'scorers' | 'minutes' | 'lineups'
  /** 0 to 1. */
  value: number
  weight: number
}

export type LoggingReview = {
  items: readonly ReviewItem[]
  /** Items that need a look: everything but suggestions. */
  count: number
  /** 0 to 100, or `null` with nothing to judge yet (a day still to come). */
  score: number | null
  parts: readonly ReviewPart[]
  /** Contradictions found: each takes `contradictionCost` off the score. */
  contradictions: number
}

/** The band a score falls in, red through yellow to green. */
export type ScoreBand = 'low' | 'fair' | 'good'

export function scoreBand(score: number): ScoreBand {
  if (score < 50) return 'low'
  return score < 80 ? 'fair' : 'good'
}

export type ReviewInput = {
  /** The matches whose result counts and that have ended: finished, not discarded, not a W.O. */
  matches: readonly Match[]
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>
  /** A championship's rosters, where a game has no lineup of its own. */
  rosters?: ReadonlyMap<TeamId, readonly PlayerId[]>
  /** A pelada's own: its day total, if any. */
  tally?: SessionTally | undefined
  /** A pelada's own: the confirmed answers, with who came. */
  confirmed?: readonly Attendance[]
  /**
   * Whether the occasion is over, so an empty log is a gap and not a day
   * still being played. A championship passes false.
   */
  over: boolean
  /**
   * Whether lineups are judged. A championship passes false: its games start
   * from the rosters, and its game page asks for a side with nobody.
   */
  lineups?: boolean
}

/*
 * Weights: the result first (it is the day), then who scored (the numbers
 * everyone reads), who came and who played, then the minutes.
 */
const weights = { result: 3, scorers: 3, presence: 2, lineups: 2, minutes: 1 } as const

/** What each contradiction takes off the score, out of 100: the data says two things at once. */
export const contradictionCost = 10

/*
 * A detail is worth half once the level below it is logged, so naming one
 * scorer never scores lower than naming none: logging more only ever helps.
 */
function depth(done: number, total: number): number {
  return total === 0 ? 1 : 0.5 + (0.5 * done) / total
}

const noEvents: readonly MatchEvent[] = []

/** What to complete or check about one pelada or championship, and how well it is logged. */
export function loggingReview(input: ReviewInput): LoggingReview {
  const { matches, eventsByMatch, tally, confirmed, over } = input
  const items: ReviewItem[] = []
  const parts: ReviewPart[] = []
  let contradictions = 0

  const logs = matches.map((match) => ({
    match,
    log: eventsByMatch.get(match.id) ?? noEvents,
  }))
  const goalsInMatches = logs.reduce((sum, { log }) => sum + scoringEvents(log).length, 0)

  /* The result: something says how the day went. A championship is judged game by game. */
  const hasResult = matches.length > 0 || tally !== undefined
  if (confirmed !== undefined && over) {
    parts.push({ part: 'result', value: hasResult ? 1 : 0, weight: weights.result })
    if (!hasResult) items.push({ kind: 'nothingLogged', severity: 'warning' })
  }

  /*
   * Presence: who came. A confirmed answer counts as present until someone
   * is marked absent, so an unmarked list is valid. It can be checked against
   * the lineups only when every match has them, and only once the day is
   * over: while it is played, a team resting is not a team that missed.
   */
  if (confirmed !== undefined && confirmed.length > 0 && (over || matches.length > 0)) {
    const lined =
      logs.length > 0 &&
      logs.every(({ match, log }) => {
        const sides = participantsOf(match, log, input.rosters)
        return sides.home.length > 0 && sides.away.length > 0
      })
    if (lined && over) {
      const onPitch = new Set(
        logs.flatMap(({ match, log }) => {
          const sides = participantsOf(match, log, input.rosters)
          return [...sides.home, ...sides.away]
        }),
      )
      const idle = confirmed.filter((row) => row.present === null && !onPitch.has(row.playerId))
      parts.push({
        part: 'presence',
        value: 1 - idle.length / confirmed.length,
        weight: weights.presence,
      })
      if (idle.length > 0) {
        items.push({
          kind: 'confirmedNotPlayed',
          severity: 'warning',
          playerIds: idle.map((row) => row.playerId),
        })
      }
    } else if (over && confirmed.every((row) => row.present === null)) {
      items.push({ kind: 'presenceUnchecked', severity: 'info', confirmed: confirmed.length })
    }
    const absent = new Set(
      confirmed.flatMap((row) => (row.present === false ? [row.playerId] : [])),
    )
    const played = new Set<PlayerId>()
    const where = new Set<MatchId>()
    for (const { match, log } of logs) {
      const sides = participantsOf(match, log, input.rosters)
      const named = creditedGoals(log).flatMap((goal) =>
        [goal.scorerId, goal.assistId].filter((id) => id !== undefined),
      )
      for (const id of [...sides.home, ...sides.away, ...named]) {
        if (!absent.has(id)) continue
        played.add(id)
        where.add(match.id)
      }
    }
    if (played.size > 0) {
      contradictions += 1
      items.push({
        kind: 'absentButPlayed',
        severity: 'danger',
        playerIds: [...played],
        matchIds: [...where],
      })
    }
  }

  /* Who scored, in the matches or in the day's total. */
  const unnamed: MatchLines[] = []
  const offSide: MatchLines[] = []
  const claims: MatchLines[] = []
  let goals = 0
  let named = 0
  for (const { match, log } of logs) {
    const credited = creditedGoals(log)
    goals += credited.length
    const missing = credited.filter((goal) => goal.scorerId === undefined)
    named += credited.length - missing.length
    if (missing.length > 0) {
      unnamed.push({ matchId: match.id, eventIds: missing.map((goal) => goal.id) })
    }
    const sides = participantsOf(match, log, input.rosters)
    const wrong = credited.filter((goal) => {
      if (goal.scorerId === undefined) return false
      const own = goal.teamId === match.homeTeamId ? sides.home : sides.away
      const other = goal.teamId === match.homeTeamId ? sides.away : sides.home
      /* A side with no lineup could have been anyone; only the other side's squad is wrong. */
      return own.length > 0 && !own.includes(goal.scorerId) && other.includes(goal.scorerId)
    })
    if (wrong.length > 0) {
      offSide.push({ matchId: match.id, eventIds: wrong.map((goal) => goal.id) })
    }
    const pending = claimsOf(log).filter((claim) => claim.state === 'pending')
    if (pending.length > 0) {
      claims.push({ matchId: match.id, eventIds: pending.map((claim) => claim.event.id) })
    }
  }
  if (goals > 0) {
    parts.push({ part: 'scorers', value: depth(named, goals), weight: weights.scorers })
    if (unnamed.length > 0) {
      items.push({
        kind: 'goalsWithoutScorer',
        severity: named > 0 ? 'warning' : 'info',
        matches: unnamed,
      })
    }
  } else if (tally !== undefined && tally.totalGoals > 0) {
    /* A day known by its total: the scorers it names. */
    const told = tally.scorers.reduce((sum, row) => sum + row.goals, 0)
    parts.push({ part: 'scorers', value: depth(told, tally.totalGoals), weight: weights.scorers })
    if (told < tally.totalGoals) {
      items.push({
        kind: 'tallyUnnamed',
        severity: told > 0 ? 'warning' : 'info',
        goals: tally.totalGoals - told,
      })
    }
  }
  if (offSide.length > 0) {
    contradictions += 1
    items.push({ kind: 'scorerNotOnSide', severity: 'danger', matches: offSide })
  }
  if (claims.length > 0) items.push({ kind: 'pendingClaims', severity: 'warning', matches: claims })

  /* Minutes of the goals: the detail of a complete day. */
  const untimed: MatchLines[] = []
  let timed = 0
  for (const { match, log } of logs) {
    const scoring = scoringEvents(log)
    const missing = scoring.filter((event) => event.minute === undefined)
    timed += scoring.length - missing.length
    if (missing.length > 0) {
      untimed.push({ matchId: match.id, eventIds: missing.map((event) => event.id) })
    }
  }
  if (goalsInMatches > 0) {
    parts.push({ part: 'minutes', value: depth(timed, goalsInMatches), weight: weights.minutes })
    if (untimed.length > 0) {
      items.push({
        kind: 'goalsWithoutMinute',
        severity: timed > 0 ? 'warning' : 'info',
        matches: untimed,
      })
    }
  }

  /* Lineups: who played each match. */
  if (logs.length > 0 && input.lineups !== false) {
    const without = logs.filter(({ match, log }) => {
      const sides = participantsOf(match, log, input.rosters)
      return sides.home.length === 0 || sides.away.length === 0
    })
    parts.push({
      part: 'lineups',
      value: depth(logs.length - without.length, logs.length),
      weight: weights.lineups,
    })
    if (without.length > 0) {
      items.push({
        kind: 'matchesWithoutLineups',
        severity: without.length < logs.length ? 'warning' : 'info',
        matchIds: without.map(({ match }) => match.id),
      })
    }
  }

  /*
   * A match played to a number of goals ends when a side reaches it, so more
   * in normal time is worth a look: a goal logged in the wrong match, or the
   * number changed after. Only a hint, never a contradiction: nothing stops
   * play going on.
   */
  const past = logs.filter(({ match, log }) => {
    const target = goalLimitOf(match)
    if (target === undefined) return false
    const normal = { home: 0, away: 0 }
    for (const event of scoringEvents(log)) {
      if (inExtraTime(event, log)) continue
      const side = scoringSideOf(match, event)
      if (side !== undefined) normal[side] += 1
    }
    return Math.max(normal.home, normal.away) > target
  })
  if (past.length > 0) {
    items.push({
      kind: 'pastGoalLimit',
      severity: 'warning',
      matchIds: past.map(({ match }) => match.id),
    })
  }

  /* A day total above what the matches hold: matches or goals are missing. */
  if (tally !== undefined && logs.length > 0 && tally.totalGoals > goalsInMatches) {
    items.push({
      kind: 'tallyAboveMatches',
      severity: 'warning',
      missing: tally.totalGoals - goalsInMatches,
    })
  } else if (tally !== undefined && logs.length === 0 && over) {
    items.push({ kind: 'logMatches', severity: 'info' })
  }

  const order: Record<ReviewSeverity, number> = { danger: 0, warning: 1, info: 2 }
  items.sort((a, b) => order[a.severity] - order[b.severity])

  const weight = parts.reduce((sum, part) => sum + part.weight, 0)
  const share =
    weight === 0
      ? 0
      : parts.reduce((sum, part) => sum + part.value * part.weight, 0) / weight -
        (contradictionCost / 100) * contradictions
  /* Down, so a day with anything left to fix never reads 100; the epsilon absorbs float error. */
  const score = weight === 0 ? null : Math.floor(100 * Math.max(0, share) + 1e-9)
  return {
    items,
    count: items.filter((item) => item.severity !== 'info').length,
    score,
    parts,
    contradictions,
  }
}
