/*
 * Extracts the sample of professionals that "Comecar de um profissional"
 * offers when adding a player, from an EA FC 25 ratings export (the user
 * approved its use on 2026-12-08):
 *
 *   node apps/web/scripts/professionals.ts [path/to/data.json]
 *
 * Only names, positions (this app's) and attributes (this app's model) are
 * written: no EA id, image, shield, club, nation or link. Run it again to
 * change the sample size, and commit what it writes. Fields the user adds by
 * hand to the output (an `avatarUrl`, anything else) are not kept by a rerun:
 * add them after the last run, or merge.
 *
 * The selection, in this order:
 * 1. Men only.
 * 2. For each of this app's positions, the `perPosition` best ranked players
 *    whose main EA position maps to it (EA's own rank: rating first, the
 *    most famous first among equals), so every position, goalkeepers
 *    included, is covered several times over.
 * 3. `secondStriker` has no EA position (nobody in FC 25 lists CF): it takes
 *    the best ranked not yet chosen whose main position is ST with CAM among
 *    their others, or CAM with ST among their others - forwards who play
 *    between the lines. They are written as second strikers.
 * 4. The rest of `sampleSize`, the best ranked not yet chosen, at their own
 *    main position.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** How many professionals the sample has. */
const sampleSize = 100
/** How many each position gets at least. 13 positions times this must stay under `sampleSize`. */
const perPosition = 5

const defaultSource = 'C:/software/personal/fut-macacos/src/modules/api/data/data.json'
const target = join(
  dirname(fileURLToPath(import.meta.url)),
  '../src/routes/app/-shared/add-person/professionals/professionals.json',
)

type Stat = { value: number }
type EaPlayer = {
  rank: number
  firstName: string
  lastName: string
  commonName: string | null
  gender: { label: string }
  position: { shortLabel: string }
  alternatePositions?: { shortLabel: string }[] | null
  stats: Record<string, Stat | undefined>
}

/** EA's position short labels to this app's `Position`. */
const positions: Record<string, string> = {
  GK: 'goalkeeper',
  CB: 'centreBack',
  RB: 'rightBack',
  RWB: 'rightBack',
  LB: 'leftBack',
  LWB: 'leftBack',
  CDM: 'defensiveMidfielder',
  CM: 'centralMidfielder',
  CAM: 'attackingMidfielder',
  RM: 'rightMidfielder',
  LM: 'leftMidfielder',
  RW: 'rightWinger',
  LW: 'leftWinger',
  CF: 'secondStriker',
  ST: 'striker',
}

/** This app's positions, in the order of its `Position` enum. */
const appPositions = [
  'goalkeeper',
  'centreBack',
  'rightBack',
  'leftBack',
  'defensiveMidfielder',
  'centralMidfielder',
  'attackingMidfielder',
  'rightMidfielder',
  'leftMidfielder',
  'rightWinger',
  'leftWinger',
  'secondStriker',
  'striker',
]

/*
 * Each of this app's details (packages/domain/src/attributes.ts) and the EA
 * stat it is read from. Groups are built from the details alone, never from
 * EA's group totals (pac, sho, pas, dri, def, phy): on a goalkeeper those are
 * the keeper card's six (diving, handling...), and elsewhere EA weighs them
 * its own way. Each group's number here is this app's weighted mean of its
 * details, so it may differ by a point or two from EA's card.
 */
const details = {
  pace: { acceleration: 'acceleration', sprintSpeed: 'sprintSpeed' },
  shooting: {
    attackPositioning: 'positioning',
    finishing: 'finishing',
    shotPower: 'shotPower',
    longShots: 'longShots',
    volleys: 'volleys',
    penalties: 'penalties',
  },
  passing: {
    vision: 'vision',
    crossing: 'crossing',
    freeKickAccuracy: 'freeKickAccuracy',
    shortPassing: 'shortPassing',
    longPassing: 'longPassing',
    curve: 'curve',
  },
  dribbling: {
    agility: 'agility',
    balance: 'balance',
    reactions: 'reactions',
    ballControl: 'ballControl',
    closeControl: 'dribbling',
    composure: 'composure',
  },
  defending: {
    interceptions: 'interceptions',
    headingAccuracy: 'headingAccuracy',
    defensiveAwareness: 'defensiveAwareness',
    standingTackle: 'standingTackle',
    slidingTackle: 'slidingTackle',
  },
  physical: {
    jumping: 'jumping',
    stamina: 'stamina',
    strength: 'strength',
    aggression: 'aggression',
  },
  goalkeeping: {
    diving: 'gkDiving',
    handling: 'gkHandling',
    kicking: 'gkKicking',
    reflexes: 'gkReflexes',
    keeperPositioning: 'gkPositioning',
  },
} as const

function score(player: EaPlayer, stat: string): number {
  const value = player.stats[stat]?.value
  if (value === undefined) throw new Error(`${nameOf(player)} has no ${stat}`)
  return Math.max(0, Math.min(100, Math.round(value)))
}

function attributesOf(player: EaPlayer) {
  return Object.fromEntries(
    Object.entries(details).map(([group, names]) => [
      group,
      {
        kind: 'detailed',
        values: Object.fromEntries(
          Object.entries(names).map(([name, stat]) => [name, score(player, stat)]),
        ),
      },
    ]),
  )
}

function nameOf(player: EaPlayer): string {
  return player.commonName ?? `${player.firstName} ${player.lastName}`.trim()
}

function mainOf(player: EaPlayer): string | undefined {
  return positions[player.position.shortLabel]
}

function others(player: EaPlayer): string[] {
  return (player.alternatePositions ?? []).map((each) => each.shortLabel)
}

function secondStrikerLike(player: EaPlayer): boolean {
  const main = player.position.shortLabel
  return (
    (main === 'ST' && others(player).includes('CAM')) ||
    (main === 'CAM' && others(player).includes('ST'))
  )
}

const source = process.argv[2] ?? defaultSource
const all = (JSON.parse(readFileSync(source, 'utf8')) as { items: EaPlayer[] }).items
  .filter((player) => player.gender.label === "Men's Football")
  .sort((a, b) => a.rank - b.rank)

const chosen = new Map<EaPlayer, string>()
function take(position: string, count: number, fits: (player: EaPlayer) => boolean): void {
  let taken = 0
  for (const player of all) {
    if (taken === count) return
    if (chosen.has(player) || !fits(player)) continue
    chosen.set(player, position)
    taken += 1
  }
}

for (const position of appPositions) {
  if (position === 'secondStriker') continue
  take(position, perPosition, (player) => mainOf(player) === position)
}
take('secondStriker', perPosition, secondStrikerLike)
for (const player of all) {
  if (chosen.size >= sampleSize) break
  const main = mainOf(player)
  if (main !== undefined && !chosen.has(player)) chosen.set(player, main)
}

const sample = [...chosen]
  .sort(([a], [b]) => a.rank - b.rank)
  .map(([player, position]) => {
    const otherPositions = [
      ...new Set(others(player).flatMap((label) => positions[label] ?? [])),
    ].filter((other) => other !== position)
    return {
      name: nameOf(player),
      position,
      ...(otherPositions.length === 0 ? {} : { otherPositions }),
      attributes: attributesOf(player),
    }
  })

/* One professional a line: small, and still easy to add an `avatarUrl` to by hand. */
writeFileSync(target, `[\n${sample.map((each) => JSON.stringify(each)).join(',\n')}\n]\n`)

const counts = new Map<string, number>()
for (const each of sample) counts.set(each.position, (counts.get(each.position) ?? 0) + 1)
console.log(`${sample.length} professionals written to ${target}`)
for (const position of appPositions) console.log(`  ${position}: ${counts.get(position) ?? 0}`)
