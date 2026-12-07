import { z } from 'zod'
import { PlayerId } from './ids'
import { lineOf, type Line, type Position } from './player'

/*
 * A lineup is a formation, one slot per place on the pitch and a bench. Slot 0
 * is the goal; the others follow the formation's lines from the back, left to
 * right. Who is in a team and where they play is one value, so the two cannot
 * disagree.
 */

/** Players on the pitch per team, goalkeeper included. */
export const TeamSize = z.number().int().min(2).max(11)
export type TeamSize = z.infer<typeof TeamSize>

/** At most this many lines, and this many players across one: what a pitch can draw. */
export const maxLines = 5
export const maxLineWidth = 5

/** Outfield players per line, from the back: [3, 2, 1]. */
export const Formation = z
  .array(z.number().int().min(1).max(maxLineWidth))
  .min(1)
  .max(maxLines)
  .refine((lines) => lines.reduce((sum, count) => sum + count, 0) <= 10, 'Too many players')
export type Formation = z.infer<typeof Formation>

/**
 * Where a place stands on the team's half, in the team's own frame: `x` from
 * its left touchline (0) to its right (100), `y` from its own goal line (0) to
 * halfway (100). See `pitch-zones.ts`.
 */
export const Spot = z.object({
  x: z.number().int().min(0).max(100),
  y: z.number().int().min(0).max(100),
})
export type Spot = z.infer<typeof Spot>

/**
 * How a team lines up, apart from who: one of the formations a team keeps.
 * Players keep their slot index from one shape to another, so slot 3 of every
 * shape is the same person.
 */
export const Shape = z.object({ formation: Formation, spots: z.array(Spot).max(11).optional() })
export type Shape = z.infer<typeof Shape>

/** The most formations a team keeps, the one in use included. */
export const maxShapes = 6

export function outfieldCount(formation: Formation): number {
  return formation.reduce((sum, count) => sum + count, 0)
}

export const Lineup = z
  .object({
    formation: Formation,
    /** `null` is a place nobody fills. */
    slots: z.array(PlayerId.nullable()).max(11),
    bench: z.array(PlayerId),
    /**
     * Where each place stands, in slot order, once someone placed people
     * freely. Absent: the formation's own layout. Spots that disagree with
     * the formation are not read (`spotsOf`), never refused.
     */
    spots: z.array(Spot).max(11).optional(),
  })
  .refine(
    (lineup) => lineup.slots.length === 1 + outfieldCount(lineup.formation),
    'One slot per place in the formation, plus the goal',
  )
  .refine((lineup) => {
    const everyone = [...lineup.slots.filter((id) => id !== null), ...lineup.bench]
    return new Set(everyone).size === everyone.length
  }, 'A player appears once in a lineup')
export type Lineup = z.infer<typeof Lineup>

/** The usual formations by outfield count, most common first. The first is the default. */
const formationsByOutfield: Record<number, readonly Formation[]> = {
  1: [[1]],
  2: [[1, 1], [2]],
  3: [
    [2, 1],
    [1, 2],
    [1, 1, 1],
  ],
  4: [
    [2, 2],
    [1, 2, 1],
    [3, 1],
    [2, 1, 1],
  ],
  5: [
    [2, 2, 1],
    [3, 1, 1],
    [2, 1, 2],
    [3, 2],
  ],
  6: [
    [3, 2, 1],
    [2, 3, 1],
    [3, 1, 2],
    [2, 2, 2],
  ],
  7: [
    [3, 3, 1],
    [3, 2, 2],
    [2, 3, 2],
  ],
  8: [
    [3, 3, 2],
    [3, 4, 1],
    [4, 3, 1],
  ],
  9: [
    [4, 3, 2],
    [3, 4, 2],
    [4, 4, 1],
  ],
  10: [
    [4, 4, 2],
    [4, 3, 3],
    [3, 5, 2],
    [4, 2, 3, 1],
  ],
}

/** Every way to put `count` players in `lines` lines, the back line growing: [1,4], [2,3], ... */
function compositions(count: number, lines: number): Formation[] {
  if (lines === 1) return count >= 1 && count <= maxLineWidth ? [[count]] : []
  const all: Formation[] = []
  for (let first = 1; first <= Math.min(maxLineWidth, count - lines + 1); first++) {
    for (const rest of compositions(count - first, lines - 1)) all.push([first, ...rest])
  }
  return all
}

const allByOutfield = new Map<number, readonly Formation[]>()

/** The usual formations for a team of this size: the short list to offer first. */
export function usualFormations(size: TeamSize): readonly Formation[] {
  return formationsByOutfield[size - 1] ?? [[Math.max(1, size - 1)]]
}

/**
 * Every formation a team of this size can play that a pitch can draw: the
 * usual ones first, then all the others by number of lines.
 */
export function formationsFor(size: TeamSize): readonly Formation[] {
  const outfield = size - 1
  const known = allByOutfield.get(outfield)
  if (known) return known
  const usual = usualFormations(size)
  const seen = new Set(usual.map(formationText))
  const others = Array.from({ length: maxLines }, (_, index) => compositions(outfield, index + 1))
    .flat()
    .filter((formation) => !seen.has(formationText(formation)))
  const all = [...usual, ...others]
  allByOutfield.set(outfield, all)
  return all
}

export function defaultFormation(size: TeamSize): Formation {
  return usualFormations(size)[0] ?? [Math.max(1, size - 1)]
}

export function formationText(formation: Formation): string {
  return formation.join('-')
}

export function emptyLineup(size: TeamSize): Lineup {
  return {
    formation: [...defaultFormation(size)],
    slots: Array.from({ length: size }, () => null),
    bench: [],
  }
}

/** Those who start on the pitch. */
export function startersOf(lineup: Lineup): PlayerId[] {
  return lineup.slots.filter((id) => id !== null)
}

/** Everyone in the lineup: starters, then bench. */
export function squadOf(lineup: Lineup): PlayerId[] {
  return [...startersOf(lineup), ...lineup.bench]
}

/** Everyone who is in both lineups. */
export function sharedPlayers(a: Lineup, b: Lineup): PlayerId[] {
  const first = new Set(squadOf(a))
  return squadOf(b).filter((id) => first.has(id))
}

export const slotRoles = [
  'GK',
  'LB',
  'CB',
  'RB',
  'DM',
  'LM',
  'CM',
  'RM',
  'AM',
  'LW',
  'ST',
  'RW',
] as const
export type SlotRole = (typeof slotRoles)[number]

/** The role of each slot, in slot order. */
export function rolesOf(formation: Formation): SlotRole[] {
  const roles: SlotRole[] = ['GK']
  formation.forEach((count, line) => {
    const back = line === 0 && formation.length > 1
    const front = line === formation.length - 1 && line > 0
    /* Midfield lines from the back: one is a midfield; two, a holding one and one ahead; three add a middle. */
    const middle = formation.length - 2
    const step = line - 1
    const [left, centre, right]: [SlotRole, SlotRole, SlotRole] = back
      ? ['LB', 'CB', 'RB']
      : front
        ? ['LW', 'ST', 'RW']
        : middle >= 2 && step === 0
          ? ['DM', 'DM', 'DM']
          : middle >= 2 && step === middle - 1
            ? ['LM', 'AM', 'RM']
            : ['LM', 'CM', 'RM']
    for (let index = 0; index < count; index++) {
      const wide = count >= 3
      roles.push(wide && index === 0 ? left : wide && index === count - 1 ? right : centre)
    }
  })
  return roles
}

const lineDepth: Record<Line, number> = { goalkeeper: 0, defender: 1, midfielder: 2, forward: 3 }

/**
 * From the goal out, by line: the formation's slots are filled line by line.
 * Someone with no position goes in the middle, between the lines that asked.
 */
function depth(position: Position | undefined): number {
  const line = lineOf(position)
  return line === undefined ? lineDepth.midfielder : lineDepth[line]
}

/**
 * A lineup from people in priority order: the first who fit start, the rest sit
 * on the bench. The first goalkeeper takes the goal; without one, the last
 * starter does once the team is full, so nobody sits out because nobody likes
 * playing in goal.
 */
export function arrangeLineup(
  players: readonly { id: PlayerId; position: Position | undefined }[],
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
  const inGoal = keeper ?? (starting.length === size ? starting.pop() : undefined)
  const field = [...starting].sort((a, b) => depth(a.position) - depth(b.position))
  const chosen = new Set([inGoal?.id, ...field.map((player) => player.id)])
  return {
    formation: [...formation],
    slots: [
      inGoal?.id ?? null,
      ...Array.from({ length: size - 1 }, (_, index) => field[index]?.id ?? null),
    ],
    bench: players.filter((player) => !chosen.has(player.id)).map((player) => player.id),
  }
}

/** Fill empty places from the bench, in bench order. */
export function promoteBench(lineup: Lineup): Lineup {
  if (lineup.bench.length === 0 || !lineup.slots.includes(null)) return lineup
  const bench = [...lineup.bench]
  const slots = lineup.slots.map((id) => id ?? bench.shift() ?? null)
  return { ...lineup, slots, bench }
}

/** Take people out. Their places go to the bench, so a team never plays short with reserves. */
export function withoutPlayers(lineup: Lineup, leaving: ReadonlySet<PlayerId>): Lineup {
  return promoteBench({
    ...lineup,
    slots: lineup.slots.map((id) => (id !== null && leaving.has(id) ? null : id)),
    bench: lineup.bench.filter((id) => !leaving.has(id)),
  })
}

/** Change the formation or the team's size, moving as few people as possible. */
export function reshapeLineup(lineup: Lineup, formation: Formation): Lineup {
  const size = 1 + outfieldCount(formation)
  if (size === lineup.slots.length) {
    /* People placed freely stood in the old formation's bands: the new one is laid out afresh. */
    return { formation: [...formation], slots: lineup.slots, bench: lineup.bench }
  }
  const [goal = null, ...field] = lineup.slots
  const queue = [...field.filter((id) => id !== null), ...lineup.bench]
  return {
    formation: [...formation],
    slots: [goal, ...Array.from({ length: size - 1 }, (_, index) => queue[index] ?? null)],
    bench: queue.slice(size - 1),
  }
}

const roleDepth: Record<SlotRole, number> = {
  GK: 0,
  LB: 1,
  CB: 1,
  RB: 1,
  DM: 2,
  LM: 2,
  CM: 2,
  RM: 2,
  AM: 2,
  LW: 3,
  ST: 3,
  RW: 3,
}

/**
 * Seat people in the empty places of a lineup, moving nobody who is there
 * (design/next-match-rules.md 5.4): who comes in takes the place of who went
 * out. The goal first: a goalkeeper takes an empty goal before anyone else is
 * placed. Then each takes an empty place in their own line, else in the
 * nearest one; an outfield player takes the goal only when nothing else is
 * left. Whoever finds no place is returned in `left`, never benched: the
 * caller decides what they wait for.
 */
export function substituteInto(
  lineup: Lineup,
  incoming: readonly { id: PlayerId; position: Position | undefined }[],
): { lineup: Lineup; left: PlayerId[] } {
  const roles = rolesOf(lineup.formation)
  const slots = [...lineup.slots]
  const there = new Set(squadOf(lineup))
  const left: PlayerId[] = []
  const keepers = incoming.filter((player) => player.position === 'goalkeeper')
  const ordered = [...keepers, ...incoming.filter((player) => !keepers.includes(player))]
  for (const player of ordered) {
    if (there.has(player.id)) continue
    const want = depth(player.position)
    let best = -1
    let distance = Number.POSITIVE_INFINITY
    slots.forEach((id, index) => {
      if (id !== null) return
      const role = roles[index]
      const away = Math.abs((role === undefined ? lineDepth.midfielder : roleDepth[role]) - want)
      /* The goal is the last place an outfield player takes. */
      const cost = index === 0 && want !== 0 ? away + 10 : away
      if (cost < distance) {
        best = index
        distance = cost
      }
    })
    if (best < 0) {
      left.push(player.id)
      continue
    }
    slots[best] = player.id
    there.add(player.id)
  }
  return { lineup: { ...lineup, slots }, left }
}
