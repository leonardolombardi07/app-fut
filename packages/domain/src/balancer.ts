import { type PlayerId } from './ids'
import { type Position } from './player'

/*
 * The balancer is a constraint solver, not "sort by rating": it spreads
 * goalkeepers, balances total skill, and honours keep-together and keep-apart
 * pairs. It is deterministic: the same input always gives the same teams.
 */

export type BalancerPlayer = { id: PlayerId; rating: number; position: Position }

export type Pair = readonly [PlayerId, PlayerId]

export type BalancerInput = {
  players: readonly BalancerPlayer[]
  teamCount: number
  /** Pairs that should play on the same team (e.g. a guest and their inviter). */
  keepTogether?: readonly Pair[]
  /** Pairs that should not play on the same team. */
  keepApart?: readonly Pair[]
}

export type BalancedTeam = { playerIds: PlayerId[]; total: number; goalkeepers: number }

export type BalancerResult = {
  teams: BalancedTeam[]
  /** Difference between the strongest and weakest team totals. Lower is better. */
  spread: number
  /** Constraint pairs that could not be honoured. */
  violations: number
}

type Assignment = Map<PlayerId, number>

function describe(input: BalancerInput, assignment: Assignment): BalancerResult {
  const teams: BalancedTeam[] = Array.from({ length: input.teamCount }, () => ({
    playerIds: [],
    total: 0,
    goalkeepers: 0,
  }))
  for (const player of input.players) {
    const team = teams[assignment.get(player.id) ?? 0]
    if (!team) continue
    team.playerIds.push(player.id)
    team.total = Math.round((team.total + player.rating) * 10) / 10
    if (player.position === 'goalkeeper') team.goalkeepers += 1
  }
  const totals = teams.map((team) => team.total)
  const together = (input.keepTogether ?? []).filter(
    ([a, b]) => assignment.get(a) !== assignment.get(b),
  ).length
  const apart = (input.keepApart ?? []).filter(
    ([a, b]) => assignment.get(a) === assignment.get(b),
  ).length
  return {
    teams,
    spread: Math.round((Math.max(...totals) - Math.min(...totals)) * 10) / 10,
    violations: together + apart,
  }
}

/** Lower is better. Constraints and goalkeeper spread outrank skill balance. */
function cost(result: BalancerResult): number {
  const keepers = result.teams.map((team) => team.goalkeepers)
  const keeperSpread = Math.max(...keepers) - Math.min(...keepers)
  return result.violations * 1000 + Math.max(0, keeperSpread - 1) * 100 + result.spread
}

export function balanceTeams(input: BalancerInput): BalancerResult {
  if (!Number.isInteger(input.teamCount) || input.teamCount < 2) {
    throw new RangeError('teamCount must be an integer of at least 2')
  }
  const teamSize = Math.ceil(input.players.length / input.teamCount)
  const sizes = new Array<number>(input.teamCount).fill(0)
  const totals = new Array<number>(input.teamCount).fill(0)
  const assignment: Assignment = new Map()

  /* Goalkeepers first so they spread one per team, then strongest to weakest. */
  const ordered = [...input.players].sort(
    (a, b) =>
      Number(b.position === 'goalkeeper') - Number(a.position === 'goalkeeper') ||
      b.rating - a.rating ||
      a.id.localeCompare(b.id),
  )
  for (const player of ordered) {
    let best = 0
    for (let team = 1; team < input.teamCount; team++) {
      const open = (sizes[team] ?? 0) < teamSize
      const bestOpen = (sizes[best] ?? 0) < teamSize
      const lighter =
        (totals[team] ?? 0) < (totals[best] ?? 0) ||
        ((totals[team] ?? 0) === (totals[best] ?? 0) && (sizes[team] ?? 0) < (sizes[best] ?? 0))
      if ((open && !bestOpen) || (open === bestOpen && lighter)) best = team
    }
    assignment.set(player.id, best)
    sizes[best] = (sizes[best] ?? 0) + 1
    totals[best] = (totals[best] ?? 0) + player.rating
  }

  /* Improve by swapping pairs across teams until no swap lowers the cost. */
  let current = describe(input, assignment)
  let improved = true
  while (improved) {
    improved = false
    for (const a of ordered) {
      for (const b of ordered) {
        const teamA = assignment.get(a.id)
        const teamB = assignment.get(b.id)
        if (teamA === undefined || teamB === undefined || teamA === teamB) continue
        assignment.set(a.id, teamB)
        assignment.set(b.id, teamA)
        const candidate = describe(input, assignment)
        if (cost(candidate) < cost(current)) {
          current = candidate
          improved = true
        } else {
          assignment.set(a.id, teamA)
          assignment.set(b.id, teamB)
        }
      }
    }
  }
  return current
}
