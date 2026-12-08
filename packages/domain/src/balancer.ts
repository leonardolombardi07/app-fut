import { stableHash } from './hash'
import { type PlayerId } from './ids'
import { defaultFormation, type Formation } from './lineup'
import { formationPositions } from './pitch-zones'
import { Position } from './player'
import { cheapestPairing, placeCost } from './position-distance'

/*
 * The balancer is a constraint solver, not "sort by rating": it spreads
 * goalkeepers, balances average skill, fits each team's people to its
 * formation, honours keep-together and keep-apart pairs and trades a little
 * balance for friendship when asked. How much each of those counts is the
 * caller's (`BalanceWeights`). It is deterministic: the same input always
 * gives the same teams. It is an assistant: what it returns is a starting
 * point for the team board.
 */

/** `position` absent: outfield, of no line in particular, fitting anywhere outfield alike. */
export type BalancerPlayer = {
  id: PlayerId
  rating: number
  position: Position | undefined
  /** Where else they play: a better place for them than one they did not list. */
  otherPositions?: readonly Position[] | undefined
}

export type Pair = readonly [PlayerId, PlayerId]

/** A pair that would rather share a team, and how many points of balance that is worth. */
export type Preference = { pair: Pair; weight: number }

/**
 * How much each aim counts, 0 for not at all; 1 each is the balancer's own
 * judgement. Keep-together and keep-apart pairs are rules, not aims: no
 * weight turns them off.
 */
export type BalanceWeights = {
  /** The teams' average levels close together. */
  level: number
  /** Multiplies the `prefer` weights. */
  affinity: number
  /** A goalkeeper each, and people in positions they play in each team's formation. */
  positions: number
}

export const defaultBalanceWeights: BalanceWeights = { level: 1, affinity: 1, positions: 1 }

export type BalancerInput = {
  /** In priority order: when not everyone fits, the last ones wait. */
  players: readonly BalancerPlayer[]
  teamCount: number
  /** Most players a team takes. Without it everyone is placed. */
  teamSize?: number
  /** Pairs that should play on the same team (e.g. a guest and their inviter). */
  keepTogether?: readonly Pair[]
  /** Pairs that should not play on the same team. */
  keepApart?: readonly Pair[]
  prefer?: readonly Preference[]
  /**
   * The formation each team lines up in, by team: what its people are fitted
   * to. A team past the end of the list lines up in the usual one for its size.
   */
  formations?: readonly Formation[]
  weights?: BalanceWeights
  /** A different starting point, for "show me another option". */
  variant?: number
}

export type BalancedTeam = {
  playerIds: PlayerId[]
  total: number
  average: number
  goalkeepers: number
}

export type BalancerResult = {
  teams: BalancedTeam[]
  /** Who did not fit, in priority order. */
  waiting: PlayerId[]
  /** Difference between the strongest and weakest team averages. Lower is better. */
  spread: number
  /** Constraint pairs that could not be honoured. */
  violations: number
}

function range(values: readonly number[]): number {
  return Math.max(...values) - Math.min(...values)
}

function round(value: number): number {
  return Math.round(value * 10) / 10
}

/**
 * Points of average level one point of position fit is worth at weight 1:
 * someone one step from a position they play (fit 3) is worth about a point
 * of average between the teams. Calibrated on the seed (architecture.md 18).
 */
const fitScale = 0.3

/** Who plays when there are more people than places: a keeper per team, then by priority. */
function chooseWhoPlays(input: BalancerInput): BalancerPlayer[] {
  if (input.teamSize === undefined) return [...input.players]
  const places = input.teamCount * input.teamSize
  const keepers = input.players
    .filter((player) => player.position === 'goalkeeper')
    .slice(0, input.teamCount)
  const others = input.players
    .filter((player) => !keepers.includes(player))
    .slice(0, Math.max(0, places - keepers.length))
  return [...keepers, ...others]
}

export function balanceTeams(input: BalancerInput): BalancerResult {
  const { teamCount, variant = 0 } = input
  const weights = input.weights ?? defaultBalanceWeights
  if (!Number.isInteger(teamCount) || teamCount < 2) {
    throw new RangeError('teamCount must be an integer of at least 2')
  }
  const playing = chooseWhoPlays(input)
  /* Another variant starts from a shuffled order, and settles in another good answer. */
  const jitter = new Map(
    playing.map((player) => [
      player.id,
      variant === 0 ? 0 : stableHash(`${variant}:${player.id}`) % 25,
    ]),
  )
  /* Goalkeepers first so they spread one per team, then strongest to weakest. */
  const players = [...playing].sort(
    (a, b) =>
      Number(b.position === 'goalkeeper') - Number(a.position === 'goalkeeper') ||
      b.rating + (jitter.get(b.id) ?? 0) - (a.rating + (jitter.get(a.id) ?? 0)) ||
      a.id.localeCompare(b.id),
  )

  const teamSize = Math.ceil(players.length / teamCount)
  const sizes = new Array<number>(teamCount).fill(0)
  const totals = new Array<number>(teamCount).fill(0)
  const teamAt: number[] = []
  for (const player of players) {
    let best = 0
    for (let team = 1; team < teamCount; team++) {
      const open = (sizes[team] ?? 0) < teamSize
      const bestOpen = (sizes[best] ?? 0) < teamSize
      const lighter =
        (totals[team] ?? 0) < (totals[best] ?? 0) ||
        ((totals[team] ?? 0) === (totals[best] ?? 0) && (sizes[team] ?? 0) < (sizes[best] ?? 0))
      if ((open && !bestOpen) || (open === bestOpen && lighter)) best = team
    }
    teamAt.push(best)
    sizes[best] = (sizes[best] ?? 0) + 1
    totals[best] = (totals[best] ?? 0) + player.rating
  }

  /* Pairs as indexes, resolved once: the cost runs thousands of times. */
  const indexOf = new Map(players.map((player, index) => [player.id, index]))
  function indexed([a, b]: Pair): [number, number][] {
    const first = indexOf.get(a)
    const second = indexOf.get(b)
    return first === undefined || second === undefined ? [] : [[first, second]]
  }
  const together = (input.keepTogether ?? []).flatMap(indexed)
  const apart = (input.keepApart ?? []).flatMap(indexed)
  const preferred = (input.prefer ?? []).flatMap(({ pair, weight }) =>
    indexed(pair).map(([a, b]) => ({ a, b, weight: weight * weights.affinity })),
  )

  /* Each team's places, and each player's fit at every position, worked out once. */
  const fallback = defaultFormation(Math.max(2, Math.min(11, input.teamSize ?? teamSize)))
  const places = Array.from({ length: teamCount }, (_, team) =>
    formationPositions(input.formations?.[team] ?? fallback).map((position) =>
      Position.options.indexOf(position),
    ),
  )
  const fits = players.map((player) =>
    Position.options.map((position) => placeCost(player, position)),
  )

  /** The least total misfit of a team's people in its places; who has no place costs nothing. */
  function fitOf(team: number): number {
    if (weights.positions === 0) return 0
    const members: number[] = []
    teamAt.forEach((at, index) => {
      if (at === team) members.push(index)
    })
    const columns = places[team] ?? []
    const cost = members.map((index) => columns.map((column) => fits[index]?.[column] ?? 0))
    const seats = cheapestPairing(cost)
    let sum = 0
    seats.forEach((seat, row) => {
      if (seat >= 0) sum += cost[row]?.[seat] ?? 0
    })
    return sum
  }
  const teamFit = Array.from({ length: teamCount }, (_, team) => fitOf(team))

  function violations(): number {
    let count = 0
    for (const [a, b] of together) if (teamAt[a] !== teamAt[b]) count++
    for (const [a, b] of apart) if (teamAt[a] === teamAt[b]) count++
    return count
  }

  /** Lower is better. Constraints and goalkeeper spread outrank everything else. */
  function cost(): number {
    const sums = new Array<number>(teamCount).fill(0)
    const keepers = new Array<number>(teamCount).fill(0)
    players.forEach((player, index) => {
      const team = teamAt[index] ?? 0
      sums[team] = (sums[team] ?? 0) + player.rating
      if (player.position === 'goalkeeper') keepers[team] = (keepers[team] ?? 0) + 1
    })
    let friendship = 0
    for (const { a, b, weight } of preferred) if (teamAt[a] !== teamAt[b]) friendship += weight
    const misfit = teamFit.reduce((sum, value) => sum + value, 0)
    return (
      violations() * 10_000 +
      (weights.positions > 0 ? Math.max(0, range(keepers) - 1) * 1000 : 0) +
      weights.level * range(sums.map((sum, team) => sum / Math.max(1, sizes[team] ?? 0))) +
      weights.positions * fitScale * misfit +
      friendship
    )
  }

  /* Improve by swapping pairs across teams until no swap lowers the cost. */
  let current = cost()
  let improved = true
  while (improved) {
    improved = false
    for (let a = 0; a < players.length; a++) {
      for (let b = a + 1; b < players.length; b++) {
        const teamA = teamAt[a]
        const teamB = teamAt[b]
        if (teamA === undefined || teamB === undefined || teamA === teamB) continue
        const fitA = teamFit[teamA] ?? 0
        const fitB = teamFit[teamB] ?? 0
        teamAt[a] = teamB
        teamAt[b] = teamA
        teamFit[teamA] = fitOf(teamA)
        teamFit[teamB] = fitOf(teamB)
        const candidate = cost()
        if (candidate < current - 1e-9) {
          current = candidate
          improved = true
        } else {
          teamAt[a] = teamA
          teamAt[b] = teamB
          teamFit[teamA] = fitA
          teamFit[teamB] = fitB
        }
      }
    }
  }

  const teams = Array.from({ length: teamCount }, (_, team): BalancedTeam => {
    const members = players.filter((_player, index) => teamAt[index] === team)
    const total = members.reduce((sum, player) => sum + player.rating, 0)
    const ids = new Set(members.map((player) => player.id))
    return {
      /* In priority order, so whoever answered last is the one on the bench. */
      playerIds: input.players.filter((player) => ids.has(player.id)).map((player) => player.id),
      total: round(total),
      average: round(total / Math.max(1, members.length)),
      goalkeepers: members.filter((player) => player.position === 'goalkeeper').length,
    }
  })
  return {
    teams,
    waiting: input.players.filter((player) => !indexOf.has(player.id)).map((player) => player.id),
    spread: round(range(teams.map((team) => team.average))),
    violations: violations(),
  }
}

export type TeamSetup = {
  kind: 'bench' | 'rotation'
  teamCount: number
  /** Players a team starts with on the pitch. */
  size: number
  /** Reserves across all teams. */
  bench: number
  waiting: number
}

/**
 * The ways a number of players usually plays: one game with everyone (extras on
 * the bench), or a rotation of full teams where the rest wait. The first is
 * the simplest one that uses everybody.
 */
export function teamSetups(present: number, playersPerTeam: number): TeamSetup[] {
  if (present < 4) return []
  const twoTeams = playersPerTeam * 2
  const single: TeamSetup = {
    kind: 'bench',
    teamCount: 2,
    size: Math.max(2, Math.min(playersPerTeam, Math.ceil(present / 2))),
    bench: Math.max(0, present - twoTeams),
    waiting: 0,
  }
  if (present <= twoTeams) return [single]
  const full = Math.floor(present / playersPerTeam)
  /* One short of a full team is still a team: 20 people at 7 a side are three teams. */
  const teamCount = present % playersPerTeam === playersPerTeam - 1 ? full + 1 : full
  return [
    single,
    {
      kind: 'rotation',
      teamCount,
      size: playersPerTeam,
      bench: 0,
      waiting: Math.max(0, present - teamCount * playersPerTeam),
    },
  ]
}
