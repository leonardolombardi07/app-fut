import { goalsCount, type GameOutcome } from './championship'
import { type MatchId, type PlayerId, type TeamId } from './ids'
import { type Match, type MatchEvent } from './match'

/*
 * A championship in numbers: the totals of its games and each team's attack,
 * defence and conduct. A projection of the games' outcomes and logs, so it
 * agrees with the tables. Only games with a score of their own count for
 * goals: a W.O., an award, an annulled game or one to be replayed has none.
 * Cards count in every game that has them, even one with no score of its own.
 */

/** One team's numbers. */
export type TeamNumbers = {
  teamId: TeamId
  /** Games with a score of their own. */
  played: number
  goalsFor: number
  goalsAgainst: number
  /** Games without conceding. */
  cleanSheets: number
  /** Games without scoring. */
  blanks: number
  yellows: number
  reds: number
}

/** The biggest margin of a game, home and away as it was played. */
export type BiggestWin = { matchId: MatchId; home: number; away: number }

export type ChampionshipNumbers = {
  /** Games with a score of their own. */
  games: number
  goals: number
  /** `null` before any game has a score. */
  goalsPerGame: number | null
  yellows: number
  reds: number
  /** Players with at least one goal that counts. */
  scorers: number
  /** Players with a goal or an assist that counts, or a card. */
  involved: number
  biggestWin: BiggestWin | undefined
  /** In the competition's team order. */
  teams: TeamNumbers[]
}

/** A score of its own: not a W.O., an award or an annulled game. */
function ownScore(outcome: GameOutcome): { home: number; away: number } | undefined {
  if (outcome === undefined || outcome === 'annulled' || outcome.absent !== undefined) {
    return undefined
  }
  return { home: outcome.home, away: outcome.away }
}

export function championshipNumbers(input: {
  teamIds: readonly TeamId[]
  matches: readonly Match[]
  events: ReadonlyMap<MatchId, readonly MatchEvent[]>
  outcomes: ReadonlyMap<MatchId, GameOutcome>
}): ChampionshipNumbers {
  const rows = new Map<TeamId, TeamNumbers>(
    input.teamIds.map((teamId) => [
      teamId,
      {
        teamId,
        played: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        cleanSheets: 0,
        blanks: 0,
        yellows: 0,
        reds: 0,
      },
    ]),
  )
  let games = 0
  let goals = 0
  let yellows = 0
  let reds = 0
  let biggestWin: BiggestWin | undefined
  const scorers = new Set<PlayerId>()
  const involved = new Set<PlayerId>()

  for (const match of input.matches) {
    if (match.status === 'discarded') continue
    const log = input.events.get(match.id) ?? []
    const official = log.filter((event) => event.status === 'official')
    for (const event of official) {
      if (event.type !== 'card') continue
      involved.add(event.playerId)
      const row = rows.get(event.teamId)
      if (event.card === 'red') {
        reds += 1
        if (row) row.reds += 1
      } else {
        yellows += 1
        if (row) row.yellows += 1
      }
    }
    const score = goalsCount(match, log) ? ownScore(input.outcomes.get(match.id)) : undefined
    if (score === undefined) continue
    games += 1
    goals += score.home + score.away
    for (const event of official) {
      if (event.type !== 'goal') continue
      if (event.scorerId !== undefined) {
        scorers.add(event.scorerId)
        involved.add(event.scorerId)
      }
      if (event.assistId !== undefined) involved.add(event.assistId)
    }
    const margin = Math.abs(score.home - score.away)
    const best = biggestWin === undefined ? -1 : Math.abs(biggestWin.home - biggestWin.away)
    if (
      margin > 0 &&
      (margin > best ||
        (margin === best &&
          biggestWin !== undefined &&
          score.home + score.away > biggestWin.home + biggestWin.away))
    ) {
      biggestWin = { matchId: match.id, ...score }
    }
    for (const [teamId, own, other] of [
      [match.homeTeamId, score.home, score.away],
      [match.awayTeamId, score.away, score.home],
    ] as const) {
      const row = rows.get(teamId)
      if (!row) continue
      row.played += 1
      row.goalsFor += own
      row.goalsAgainst += other
      if (other === 0) row.cleanSheets += 1
      if (own === 0) row.blanks += 1
    }
  }

  return {
    games,
    goals,
    goalsPerGame: games === 0 ? null : goals / games,
    yellows,
    reds,
    scorers: scorers.size,
    involved: involved.size,
    biggestWin,
    teams: [...rows.values()],
  }
}
