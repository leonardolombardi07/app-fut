import { type Position } from './player'

/*
 * How well someone fits a place on the pitch, for everything that seats people
 * by itself: the balancer, a fresh lineup, a substitute. The order is fixed: a
 * player's own position, then another they play, then the nearest one by
 * `positionDistance`. architecture.md section 18 has the reasoning.
 */

/** What a player says about where they play: a `Player`, or anything carrying its two fields. */
export type PlaysAt = {
  position?: Position | undefined
  otherPositions?: readonly Position[] | undefined
}

/** Every position someone plays, their own first. */
function playedBy(player: PlaysAt): readonly Position[] {
  const others = (player.otherPositions ?? []).filter((position) => position !== player.position)
  return player.position === undefined ? others : [player.position, ...others]
}

/**
 * Where an outfield position stands on a team's half: `depth` from its own
 * goal (1, the back line, to 5, the striker) and `side` across (-1 left, 0
 * centre, 1 right). The goalkeeper has no place among them.
 */
const outfieldSpot: Record<Exclude<Position, 'goalkeeper'>, { depth: number; side: number }> = {
  centreBack: { depth: 1, side: 0 },
  rightBack: { depth: 1, side: 1 },
  leftBack: { depth: 1, side: -1 },
  defensiveMidfielder: { depth: 2, side: 0 },
  centralMidfielder: { depth: 3, side: 0 },
  rightMidfielder: { depth: 3, side: 1 },
  leftMidfielder: { depth: 3, side: -1 },
  attackingMidfielder: { depth: 4, side: 0 },
  rightWinger: { depth: 4, side: 1 },
  leftWinger: { depth: 4, side: -1 },
  secondStriker: { depth: 4.5, side: 0 },
  striker: { depth: 5, side: 0 },
}

/** The goal is a craft of its own: further from the nearest outfield place than any two of those are apart. */
const goalGap = 5

/**
 * How far apart two positions are, as a player would feel moving from one to
 * the other: steps up the pitch plus steps across. 0 is the same position;
 * 1 is a neighbour (a defensive midfielder at centre-back, a central
 * midfielder out wide); 5 is the far end of the outfield (a right-back as a
 * left winger); a goalkeeper is 6 from a centre-back and 10 from a striker.
 */
export function positionDistance(a: Position, b: Position): number {
  if (a === b) return 0
  if (a === 'goalkeeper' || b === 'goalkeeper') {
    const other = a === 'goalkeeper' ? b : a
    return other === 'goalkeeper' ? 0 : goalGap + outfieldSpot[other].depth
  }
  const from = outfieldSpot[a]
  const to = outfieldSpot[b]
  return Math.abs(from.depth - to.depth) + Math.abs(from.side - to.side)
}

/** What playing somewhere they did not list costs, before the distance: worse than any listed place. */
const unlisted = 2
/** Someone who said nothing: as good anywhere outfield as an unlisted neighbour, poor in goal. */
const unknownOutfield = 1.5
const unknownGoal = unlisted + goalGap + 1

/**
 * The cost of a player standing at a position, lower is better: 0 in their
 * own position, 1 in another they play, else 2 plus the distance from the
 * nearest position they play.
 */
export function placeCost(player: PlaysAt, at: Position): number {
  const played = playedBy(player)
  if (played.length === 0) return at === 'goalkeeper' ? unknownGoal : unknownOutfield
  if (player.position === at) return 0
  if (played.includes(at)) return 1
  return unlisted + Math.min(...played.map((position) => positionDistance(position, at)))
}

/** Whether someone keeps goal: as their own position or as another they play. */
export function playsInGoal(player: PlaysAt): boolean {
  return playedBy(player).includes('goalkeeper')
}

/**
 * The cheapest way to pair rows with columns, one each (the Hungarian method):
 * `cost[row][column]`, every row the same length. Returns the column of each
 * row; with more rows than columns the rows left over get `-1`. Ties go to the
 * lower index, so the answer is deterministic.
 */
export function cheapestPairing(cost: readonly (readonly number[])[]): number[] {
  const rows = cost.length
  const columns = cost[0]?.length ?? 0
  if (rows === 0 || columns === 0) return Array.from({ length: rows }, () => -1)
  if (rows > columns) {
    /* Solve it the other way round: every column gets a row. */
    const transposed = Array.from({ length: columns }, (_, column) =>
      cost.map((row) => row[column] ?? 0),
    )
    const rowOf = cheapestPairing(transposed)
    const columnOf = Array.from({ length: rows }, () => -1)
    rowOf.forEach((row, column) => {
      if (row >= 0) columnOf[row] = column
    })
    return columnOf
  }
  /* Potentials and matching, 1-based with 0 as the free start (e-maxx's formulation). */
  const u = new Array<number>(rows + 1).fill(0)
  const v = new Array<number>(columns + 1).fill(0)
  const matchedRow = new Array<number>(columns + 1).fill(0)
  const way = new Array<number>(columns + 1).fill(0)
  for (let row = 1; row <= rows; row++) {
    matchedRow[0] = row
    let column0 = 0
    const least = new Array<number>(columns + 1).fill(Number.POSITIVE_INFINITY)
    const used = new Array<boolean>(columns + 1).fill(false)
    do {
      used[column0] = true
      const row0 = matchedRow[column0] ?? 0
      let delta = Number.POSITIVE_INFINITY
      let column1 = 0
      for (let column = 1; column <= columns; column++) {
        if (used[column]) continue
        const reduced = (cost[row0 - 1]?.[column - 1] ?? 0) - (u[row0] ?? 0) - (v[column] ?? 0)
        if (reduced < (least[column] ?? 0)) {
          least[column] = reduced
          way[column] = column0
        }
        if ((least[column] ?? 0) < delta) {
          delta = least[column] ?? 0
          column1 = column
        }
      }
      for (let column = 0; column <= columns; column++) {
        if (used[column]) {
          const at = matchedRow[column] ?? 0
          u[at] = (u[at] ?? 0) + delta
          v[column] = (v[column] ?? 0) - delta
        } else {
          least[column] = (least[column] ?? 0) - delta
        }
      }
      column0 = column1
    } while ((matchedRow[column0] ?? 0) !== 0)
    do {
      const column1 = way[column0] ?? 0
      matchedRow[column0] = matchedRow[column1] ?? 0
      column0 = column1
    } while (column0 !== 0)
  }
  const columnOf = Array.from({ length: rows }, () => -1)
  for (let column = 1; column <= columns; column++) {
    const row = matchedRow[column] ?? 0
    if (row > 0) columnOf[row - 1] = column - 1
  }
  return columnOf
}

/**
 * People seated in places at the least total cost: the place index of each
 * person, `-1` for who gets none (more people than places). The cost of
 * leaving someone out is 0, so who sits out is decided by the caller first.
 */
export function seatAtBest(
  people: readonly PlaysAt[],
  places: readonly Position[],
  extra: (person: number, place: number) => number = () => 0,
): number[] {
  return cheapestPairing(
    people.map((person, index) =>
      places.map((place, at) => placeCost(person, place) + extra(index, at)),
    ),
  )
}
