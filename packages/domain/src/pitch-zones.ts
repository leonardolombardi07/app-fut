import {
  Formation,
  type Spot,
  formationText,
  maxLineWidth,
  outfieldCount,
  type Lineup,
} from './lineup'
import { lineOf, otherPositionsOf, type Player, type Position } from './player'

/*
 * Where players stand on their half of the pitch, and what the app reads from
 * it. A spot is in the team's own frame, whatever way a screen draws the
 * pitch: `x` from the team's left touchline (0) to its right (100), `y` from
 * its own goal line (0) to the halfway line (100). Whole numbers, so two
 * devices never disagree over a rounding.
 *
 * The half is cut into zones. Depth makes bands: the goal, then five bands
 * that are the lines of a formation (defence, holding midfield, midfield,
 * attacking midfield, attack); width makes three lanes (left, centre, right).
 * Each zone is one of the thirteen positions. The formation is how many
 * players stand in each band, empty bands left out, so where people stand is
 * what numbers it: three at the back, one holding, one ahead, one up front is
 * 3-1-1-1. The band edges are set so a 7-a-side's usual 3-2-1 keeps both
 * midfielders in the middle band.
 */

/** Below this depth is the goal: only the goalkeeper's place. */
export const goalDepth = 12

/** Where each band starts, from the back: defence, holding, midfield, attacking, attack. */
export const bandStarts = [goalDepth, 32, 46, 62, 76] as const

/** Lanes: left of this is the left, right of `100 - laneEdge` the right. */
export const laneEdge = 30

/** Each band's depth when a formation is laid out without anyone moved. */
const bandRest = [22, 39, 54, 69, 88] as const

/** Which bands a formation of so many lines stands in, from the back. */
const bandsForLines: Record<number, readonly number[]> = {
  1: [2],
  2: [0, 4],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 2, 3, 4],
}

/** The band a depth falls in, 0 to 4 from the back; `-1` is the goal. */
export function bandOf(y: number): number {
  if (y < goalDepth) return -1
  let band = 0
  bandStarts.forEach((start, index) => {
    if (y >= start) band = index
  })
  return band
}

type Lane = 'left' | 'centre' | 'right'

function laneOf(x: number): Lane {
  if (x < laneEdge) return 'left'
  if (x > 100 - laneEdge) return 'right'
  return 'centre'
}

/* The position of each zone: one row per band, from the back. */
const zonePositions: readonly Record<Lane, Position>[] = [
  { left: 'leftBack', centre: 'centreBack', right: 'rightBack' },
  { left: 'leftMidfielder', centre: 'defensiveMidfielder', right: 'rightMidfielder' },
  { left: 'leftMidfielder', centre: 'centralMidfielder', right: 'rightMidfielder' },
  { left: 'leftWinger', centre: 'attackingMidfielder', right: 'rightWinger' },
  { left: 'leftWinger', centre: 'striker', right: 'rightWinger' },
]

/** In the centre of the attack, a striker who stands this deep or deeper plays behind the front. */
const secondStrikerDepth = 82

/** The position a spot is in. */
export function positionAt(spot: Spot): Position {
  const band = bandOf(spot.y)
  if (band < 0) return 'goalkeeper'
  const lane = laneOf(spot.x)
  if (band === 4 && lane === 'centre' && spot.y < secondStrikerDepth) return 'secondStriker'
  return zonePositions[band]?.[lane] ?? 'centralMidfielder'
}

/** Keep a spot on the half: the goalkeeper in the goal, everyone else out of it. */
export function clampSpot(spot: Spot, goalkeeper: boolean): Spot {
  const x = Math.round(Math.min(100, Math.max(0, spot.x)))
  const y = Math.round(spot.y)
  return {
    x,
    y: goalkeeper ? Math.min(goalDepth - 1, Math.max(0, y)) : Math.min(100, Math.max(goalDepth, y)),
  }
}

/** The goalkeeper's place when nobody moved them. */
const goalRest: Spot = { x: 50, y: 5 }

/** Where a formation's places stand when nobody moved anyone: each line in its band, spread evenly. */
export function defaultSpots(formation: Formation): Spot[] {
  const bands = bandsForLines[formation.length] ?? bandsForLines[5] ?? []
  const spots: Spot[] = [goalRest]
  formation.forEach((count, line) => {
    const y = bandRest[bands[line] ?? 2] ?? 54
    for (let index = 0; index < count; index++) {
      spots.push({ x: Math.round(((index + 1) * 100) / (count + 1)), y })
    }
  })
  return spots
}

/** The formation people's spots make: how many stand in each band, empty bands left out. */
export function formationOfSpots(spots: readonly Spot[]): Formation | undefined {
  const counts = [0, 0, 0, 0, 0]
  for (const spot of spots.slice(1)) {
    const band = Math.max(0, bandOf(spot.y))
    counts[band] = (counts[band] ?? 0) + 1
  }
  const formation = counts.filter((count) => count > 0)
  const parsed = Formation.safeParse(formation)
  return parsed.success && formation.every((count) => count <= maxLineWidth)
    ? parsed.data
    : undefined
}

/**
 * Where each place of a lineup stands: its own spots when they agree with its
 * formation, else the formation's layout. Read tolerantly: spots that no
 * longer fit (a writer changed the formation and left them) are not read.
 */
export function spotsOf(lineup: Lineup): Spot[] {
  const own = lineup.spots
  if (own?.length === lineup.slots.length) {
    const formation = formationOfSpots(own)
    if (formation && formationText(formation) === formationText(lineup.formation)) return own
  }
  return defaultSpots(lineup.formation)
}

/** The position of each place of a lineup, in slot order. */
export function positionsOf(lineup: Lineup): Position[] {
  return spotsOf(lineup).map((spot, index) => (index === 0 ? 'goalkeeper' : positionAt(spot)))
}

/** The position of each place of a formation laid out as it is, in slot order. */
export function formationPositions(formation: Formation): Position[] {
  return defaultSpots(formation).map((spot, index) =>
    index === 0 ? 'goalkeeper' : positionAt(spot),
  )
}

/**
 * Move one place of a lineup to a spot; its player goes with it. The formation
 * is read again from the bands and the places put back in order (the goal,
 * then by band from the back, each band from the left), so slot order always
 * follows where people stand. `undefined` when a band would hold more than a
 * pitch can draw across.
 */
export function placeAt(lineup: Lineup, index: number, spot: Spot): Lineup | undefined {
  const spots = spotsOf(lineup)
  if (spots[index] === undefined || lineup.slots[index] === undefined) return undefined
  const moved = spots.map((current, at) => (at === index ? clampSpot(spot, index === 0) : current))
  const [goal, ...field] = moved.map((at, slot) => ({
    spot: at,
    playerId: lineup.slots[slot] ?? null,
  }))
  if (goal === undefined) return undefined
  const ordered = [...field].sort(
    (a, b) => bandOf(a.spot.y) - bandOf(b.spot.y) || a.spot.x - b.spot.x || a.spot.y - b.spot.y,
  )
  const all = [goal, ...ordered]
  const formation = formationOfSpots(all.map((place) => place.spot))
  if (formation === undefined || outfieldCount(formation) !== field.length) return undefined
  return {
    ...lineup,
    formation,
    slots: all.map((place) => place.playerId),
    spots: all.map((place) => place.spot),
  }
}

/**
 * How well a place suits a player, from the positions they say they play:
 * their main one, one of their others, another of the same line as either,
 * or none of those. `null` when they said no position at all: there is
 * nothing to judge.
 */
export type PositionFit = 'main' | 'other' | 'sameLine' | 'never'

export function positionFit(
  player: Pick<Player, 'position' | 'otherPositions'>,
  position: Position,
): PositionFit | null {
  if (player.position === position) return 'main'
  const others = otherPositionsOf(player)
  if (player.position === undefined && others.length === 0) return null
  if (others.includes(position)) return 'other'
  const line = lineOf(position)
  return lineOf(player.position) === line || others.some((other) => lineOf(other) === line)
    ? 'sameLine'
    : 'never'
}
