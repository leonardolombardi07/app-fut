import { type PlayerId } from './ids'
import {
  defaultFormation,
  outfieldCount,
  squadOf,
  type Formation,
  type Lineup,
  type TeamSize,
} from './lineup'
import { formationPositions, positionsOf } from './pitch-zones'
import { playsInGoal, seatAtBest, type PlaysAt } from './position-distance'

/*
 * Seating people in a lineup by themselves: a fresh lineup for a team, and
 * who comes in to fill the places someone left. Each place is the position
 * the pitch shows for it (`pitch-zones.ts`), and people take the places that
 * fit them best together (`position-distance.ts`).
 */

/** Someone a lineup seats: who, and where they play. */
export type LineupPlayer = PlaysAt & { id: PlayerId }

/**
 * A lineup from people in priority order: the first who fit start, the rest
 * sit on the bench. The first goalkeeper takes the goal; without one, the last
 * starter who also plays in goal, else the last starter once the team is
 * full, so nobody sits out because nobody likes playing in goal. The others
 * take the places that fit them best together (`position-distance.ts`): their own
 * position, else one they play, else the nearest.
 */
export function arrangeLineup(
  players: readonly LineupPlayer[],
  size: TeamSize,
  preferred?: Formation,
): Lineup {
  const formation =
    preferred && outfieldCount(preferred) === size - 1 ? preferred : defaultFormation(size)
  const keeper = players.find((player) => player.position === 'goalkeeper')
  /* A second goalkeeper plays outfield only after everyone else has a place. */
  const others = players
    .filter((player) => player !== keeper)
    .sort((a, b) => Number(a.position === 'goalkeeper') - Number(b.position === 'goalkeeper'))
  const starting = others.slice(0, keeper ? size - 1 : size)
  const stand = [...starting].reverse().find(playsInGoal)
  const inGoal =
    keeper ?? stand ?? (starting.length === size ? starting[starting.length - 1] : undefined)
  const field = starting.filter((player) => player !== inGoal)
  const places = formationPositions(formation).slice(1)
  const seats = seatAtBest(field, places)
  const slots: (PlayerId | null)[] = [inGoal?.id ?? null, ...places.map(() => null)]
  field.forEach((player, index) => {
    const seat = seats[index] ?? -1
    if (seat >= 0) slots[seat + 1] = player.id
  })
  const chosen = new Set(slots)
  return {
    formation: [...formation],
    slots,
    bench: players.filter((player) => !chosen.has(player.id)).map((player) => player.id),
  }
}

/** What an outfield player in goal costs on top of the fit: the goal is the last place they take. */
const goalLastResort = 10

/**
 * Seat people in the empty places of a lineup, moving nobody who is there
 * (architecture.md section 18, "People are seated where they play"): who comes in takes the place of who went
 * out. Goalkeepers come first, so one takes an empty goal before anyone else
 * is placed; then the rest, in order, as many as there are places, take the
 * places that fit them best together (`position-distance.ts`). Someone who does not
 * play in goal takes it only when nothing else is left. Whoever finds no place
 * is returned in `left`, never benched: the caller decides what they wait for.
 */
export function substituteInto(
  lineup: Lineup,
  incoming: readonly LineupPlayer[],
): { lineup: Lineup; left: PlayerId[] } {
  const positions = positionsOf(lineup)
  const slots = [...lineup.slots]
  const there = new Set(squadOf(lineup))
  const fresh = incoming.filter(
    (player, index) =>
      !there.has(player.id) && incoming.findIndex((other) => other.id === player.id) === index,
  )
  const keepers = fresh.filter((player) => player.position === 'goalkeeper')
  const ordered = [...keepers, ...fresh.filter((player) => !keepers.includes(player))]
  const empty = slots.flatMap((id, index) => (id === null ? [index] : []))
  const seated = ordered.slice(0, empty.length)
  const seats = seatAtBest(
    seated,
    empty.map((index) => positions[index] ?? 'centralMidfielder'),
    (person, place) =>
      empty[place] === 0 && !playsInGoal(seated[person] ?? {}) ? goalLastResort : 0,
  )
  seated.forEach((player, index) => {
    const slot = empty[seats[index] ?? -1]
    if (slot !== undefined) slots[slot] = player.id
  })
  return {
    lineup: { ...lineup, slots },
    left: ordered.slice(empty.length).map((player) => player.id),
  }
}
