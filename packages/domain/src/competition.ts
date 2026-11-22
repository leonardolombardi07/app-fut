import { z } from 'zod'
import { GameFormat } from './group'
import { CompetitionId, GroupId, PlayerId, TeamId, VenueId } from './ids'
import { type Match, type MatchEvent, outcomeOf, scoreOf, tallyPlayers } from './match'
import { Centavos } from './money'
import { Kit } from './session'

/** A persistent team, as opposed to a throwaway session team. */
export const CompetitionTeam = z.object({
  id: TeamId,
  name: z.string().min(1),
  kit: Kit,
  playerIds: z.array(PlayerId),
})
export type CompetitionTeam = z.infer<typeof CompetitionTeam>

export const PointsRule = z.object({
  win: z.number().int(),
  draw: z.number().int(),
  loss: z.number().int(),
})
export type PointsRule = z.infer<typeof PointsRule>

export const Competition = z.object({
  id: CompetitionId,
  name: z.string().min(1),
  /** Present for an internal competition run by one group. */
  groupId: GroupId.optional(),
  venueId: VenueId.optional(),
  format: GameFormat,
  /** The skeleton supports a single round-robin stage; other templates come later. */
  template: z.enum(['league', 'cup']),
  status: z.enum(['draft', 'registration', 'running', 'finished']),
  points: PointsRule,
  teams: z.array(CompetitionTeam),
  entryFee: Centavos.optional(),
})
export type Competition = z.infer<typeof Competition>

export type Pairing = { home: TeamId; away: TeamId }

/**
 * Single round-robin by the circle method. With an odd number of teams, one
 * team rests each round. Home and away alternate so no team hosts every round.
 */
export function generateRoundRobin(teamIds: readonly TeamId[]): Pairing[][] {
  if (teamIds.length < 2) return []
  const slots: (TeamId | null)[] = [...teamIds]
  if (slots.length % 2 === 1) slots.push(null)
  const half = slots.length / 2
  const rounds: Pairing[][] = []
  for (let round = 0; round < slots.length - 1; round++) {
    const pairings: Pairing[] = []
    for (let i = 0; i < half; i++) {
      const a = slots[i]
      const b = slots[slots.length - 1 - i]
      if (!a || !b) continue
      pairings.push(round % 2 === 0 ? { home: a, away: b } : { home: b, away: a })
    }
    rounds.push(pairings)
    /* Keep the first slot fixed and rotate the rest clockwise. */
    const last = slots.pop()
    if (last !== undefined) slots.splice(1, 0, last)
  }
  return rounds
}

export type StandingRow = {
  teamId: TeamId
  played: number
  won: number
  drawn: number
  lost: number
  goalsFor: number
  goalsAgainst: number
  goalDifference: number
  points: number
}

/**
 * League table from finished matches. Ordered by points, then goal difference,
 * then goals scored; remaining ties keep the registration order of the teams.
 */
export function computeStandings(
  teams: readonly Pick<CompetitionTeam, 'id'>[],
  matches: readonly Match[],
  eventsByMatch: ReadonlyMap<Match['id'], readonly MatchEvent[]>,
  points: PointsRule,
): StandingRow[] {
  const rows = new Map<TeamId, StandingRow>(
    teams.map((team) => [
      team.id,
      {
        teamId: team.id,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        goalDifference: 0,
        points: 0,
      },
    ]),
  )
  for (const match of matches) {
    if (match.status !== 'finished') continue
    const home = rows.get(match.homeTeamId)
    const away = rows.get(match.awayTeamId)
    if (!home || !away) continue
    const score = scoreOf(match, eventsByMatch.get(match.id) ?? [])
    const outcome = outcomeOf(score)
    home.played += 1
    away.played += 1
    home.goalsFor += score.home
    home.goalsAgainst += score.away
    away.goalsFor += score.away
    away.goalsAgainst += score.home
    if (outcome === 'draw') {
      home.drawn += 1
      away.drawn += 1
      home.points += points.draw
      away.points += points.draw
    } else {
      const [winner, loser] = outcome === 'home' ? [home, away] : [away, home]
      winner.won += 1
      loser.lost += 1
      winner.points += points.win
      loser.points += points.loss
    }
  }
  const order = new Map(teams.map((team, index) => [team.id, index]))
  return [...rows.values()]
    .map((row) => ({ ...row, goalDifference: row.goalsFor - row.goalsAgainst }))
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.goalDifference - a.goalDifference ||
        b.goalsFor - a.goalsFor ||
        (order.get(a.teamId) ?? 0) - (order.get(b.teamId) ?? 0),
    )
}

export type ScorerRow = { playerId: PlayerId; goals: number; assists: number }

/** Players with at least one goal, most goals first, assists as tiebreak. */
export function topScorers(events: readonly MatchEvent[]): ScorerRow[] {
  return [...tallyPlayers(events)]
    .filter(([, tally]) => tally.goals > 0)
    .map(([playerId, tally]) => ({ playerId, goals: tally.goals, assists: tally.assists }))
    .sort(
      (a, b) => b.goals - a.goals || b.assists - a.assists || a.playerId.localeCompare(b.playerId),
    )
}
