import { z } from 'zod'
import { lineOf, type Line, type Position } from './player'
import { SkillScore, skillScore } from './score'

/*
 * Player attributes: six groups for the field and one for goalkeeping, each
 * from 0 to 100. A group is either one number (the simple case, what nearly
 * everyone edits) or its detailed attributes, whose weighted mean is the group.
 * A group nobody rated is absent: unknown is not zero.
 */

/** Each group's details and what share of the group each is. Shares add up to 100. */
export const attributeWeights = {
  pace: { acceleration: 45, sprintSpeed: 55 },
  shooting: {
    attackPositioning: 5,
    finishing: 45,
    shotPower: 20,
    longShots: 20,
    volleys: 5,
    penalties: 5,
  },
  passing: {
    vision: 20,
    crossing: 20,
    freeKickAccuracy: 5,
    shortPassing: 35,
    longPassing: 15,
    curve: 5,
  },
  dribbling: {
    agility: 10,
    balance: 5,
    reactions: 5,
    ballControl: 30,
    closeControl: 40,
    composure: 10,
  },
  defending: {
    interceptions: 20,
    headingAccuracy: 10,
    defensiveAwareness: 30,
    standingTackle: 30,
    slidingTackle: 10,
  },
  physical: { jumping: 5, stamina: 25, strength: 50, aggression: 20 },
  goalkeeping: { diving: 20, handling: 20, kicking: 10, reflexes: 25, keeperPositioning: 25 },
} as const

export const AttributeGroup = z.enum([
  'pace',
  'shooting',
  'passing',
  'dribbling',
  'defending',
  'physical',
  'goalkeeping',
])
export type AttributeGroup = z.infer<typeof AttributeGroup>

export const fieldGroups = [
  'pace',
  'shooting',
  'passing',
  'dribbling',
  'defending',
  'physical',
] as const satisfies readonly AttributeGroup[]

export type AttributeName = {
  [Group in AttributeGroup]: keyof (typeof attributeWeights)[Group]
}[AttributeGroup]

function groupScore<const Values extends z.ZodRawShape>(values: Values) {
  return z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('simple'), value: SkillScore }),
    z.object({ kind: z.literal('detailed'), values: z.object(values) }),
  ])
}

export const Attributes = z.object({
  /**
   * The overall, stored: one number for the player, the same whatever position
   * they play ("One scale", docs/architecture.md). Set by its own slider and
   * never moved by a group's; absent until someone sets it, and then the
   * groups' weighted mean for their position stands in (`overallOf`).
   */
  overall: SkillScore.optional(),
  pace: groupScore({ acceleration: SkillScore, sprintSpeed: SkillScore }).optional(),
  shooting: groupScore({
    attackPositioning: SkillScore,
    finishing: SkillScore,
    shotPower: SkillScore,
    longShots: SkillScore,
    volleys: SkillScore,
    penalties: SkillScore,
  }).optional(),
  passing: groupScore({
    vision: SkillScore,
    crossing: SkillScore,
    freeKickAccuracy: SkillScore,
    shortPassing: SkillScore,
    longPassing: SkillScore,
    curve: SkillScore,
  }).optional(),
  dribbling: groupScore({
    agility: SkillScore,
    balance: SkillScore,
    reactions: SkillScore,
    ballControl: SkillScore,
    closeControl: SkillScore,
    composure: SkillScore,
  }).optional(),
  defending: groupScore({
    interceptions: SkillScore,
    headingAccuracy: SkillScore,
    defensiveAwareness: SkillScore,
    standingTackle: SkillScore,
    slidingTackle: SkillScore,
  }).optional(),
  physical: groupScore({
    jumping: SkillScore,
    stamina: SkillScore,
    strength: SkillScore,
    aggression: SkillScore,
  }).optional(),
  goalkeeping: groupScore({
    diving: SkillScore,
    handling: SkillScore,
    kicking: SkillScore,
    reflexes: SkillScore,
    keeperPositioning: SkillScore,
  }).optional(),
})
export type Attributes = z.infer<typeof Attributes>

type Detail = { name: AttributeName; weight: number }

/*
 * `Object.entries` widens the keys to string, so this is the one place they are
 * narrowed back: the keys come from the constant above.
 */
const detailsByGroup = new Map<AttributeGroup, readonly Detail[]>(
  AttributeGroup.options.map((group) => [
    group,
    Object.entries(attributeWeights[group]).map(([name, weight]) => ({
      name: name as AttributeName,
      weight,
    })),
  ]),
)

/** The detailed attributes of a group, in display order. */
export function attributesIn(group: AttributeGroup): readonly Detail[] {
  return detailsByGroup.get(group) ?? []
}

function weightedMean(group: AttributeGroup, values: ReadonlyMap<string, number>): number {
  let total = 0
  for (const { name, weight } of attributesIn(group)) total += (values.get(name) ?? 0) * weight
  return total / 100
}

/** A group's value, or `null` when nobody rated it. */
export function groupValue(attributes: Attributes, group: AttributeGroup): SkillScore | null {
  const score = attributes[group]
  if (!score) return null
  if (score.kind === 'simple') return score.value
  return skillScore(weightedMean(group, new Map(Object.entries(score.values))))
}

/** One detail's value. In a simple group every detail reads as the group's number. */
export function detailValue(
  attributes: Attributes,
  group: AttributeGroup,
  name: AttributeName,
): SkillScore | null {
  const score = attributes[group]
  if (!score) return null
  if (score.kind === 'simple') return score.value
  const values: Partial<Record<AttributeName, SkillScore>> = score.values
  return values[name] ?? null
}

/**
 * Set a group to a number. A detailed group keeps its shape: its details move
 * together until their weighted mean is that number.
 */
export function setGroup(
  attributes: Attributes,
  group: AttributeGroup,
  target: SkillScore,
): Attributes {
  const score = attributes[group]
  if (score?.kind !== 'detailed') {
    return Attributes.parse({ ...attributes, [group]: { kind: 'simple', value: target } })
  }
  const values = new Map<string, number>(Object.entries(score.values))
  /* Each step moves the rounded mean by one at most, so the target is never jumped over. */
  for (let step = 0; step <= 100; step++) {
    const current = Math.round(weightedMean(group, values))
    if (current === target) break
    const by = current < target ? 1 : -1
    for (const [name, value] of values) values.set(name, skillScore(value + by))
  }
  return Attributes.parse({
    ...attributes,
    [group]: { kind: 'detailed', values: Object.fromEntries(values) },
  })
}

/** Set one detail. The first edit of a simple group starts every sibling at the group's value. */
export function setDetail(
  attributes: Attributes,
  group: AttributeGroup,
  name: AttributeName,
  value: SkillScore,
): Attributes {
  const fallback = groupValue(attributes, group) ?? value
  const values = attributesIn(group).map(
    (detail) =>
      [
        detail.name,
        detail.name === name ? value : (detailValue(attributes, group, detail.name) ?? fallback),
      ] as const,
  )
  return Attributes.parse({
    ...attributes,
    [group]: { kind: 'detailed', values: Object.fromEntries(values) },
  })
}

/** Forget the details and keep the group's number. */
export function simplifyGroup(attributes: Attributes, group: AttributeGroup): Attributes {
  const value = groupValue(attributes, group)
  return value === null
    ? attributes
    : Attributes.parse({ ...attributes, [group]: { kind: 'simple', value } })
}

const overallWeights: Record<Line, Partial<Record<AttributeGroup, number>>> = {
  goalkeeper: { goalkeeping: 100 },
  defender: { pace: 12, shooting: 3, passing: 12, dribbling: 8, defending: 45, physical: 20 },
  midfielder: { pace: 12, shooting: 14, passing: 28, dribbling: 24, defending: 12, physical: 10 },
  forward: { pace: 22, shooting: 34, passing: 12, dribbling: 22, defending: 2, physical: 8 },
}

/** No position said: an outfield player of no line in particular, every group counting the same. */
const allRoundWeights: Partial<Record<AttributeGroup, number>> = Object.fromEntries(
  fieldGroups.map((group) => [group, 1]),
)

function weightsFor(position: Position | undefined): Partial<Record<AttributeGroup, number>> {
  const line = lineOf(position)
  return line === undefined ? allRoundWeights : overallWeights[line]
}

/**
 * The groups that make up the overall of a position, in display order. No
 * position is an outfield player.
 */
export function groupsFor(position: Position | undefined): readonly AttributeGroup[] {
  return lineOf(position) === 'goalkeeper' ? ['goalkeeping'] : fieldGroups
}

/**
 * The overall the groups add up to for a position, over the groups that were
 * rated. `null` when none was. With no position, the plain mean of the
 * outfield groups. What the stored overall falls back to, and what "Geral
 * acompanha" sets it to.
 */
export function computedOverall(
  attributes: Attributes,
  position: Position | undefined,
): SkillScore | null {
  const weightOf = weightsFor(position)
  let total = 0
  let weights = 0
  for (const group of groupsFor(position)) {
    const value = groupValue(attributes, group)
    const weight = weightOf[group] ?? 0
    if (value === null) continue
    total += value * weight
    weights += weight
  }
  return weights === 0 ? null : skillScore(total / weights)
}

/**
 * The player's overall: the stored one, else what the groups add up to for
 * their position. Everything that reads an overall (the Nota, the balancer,
 * rankings, the Régua) reads this one.
 */
export function overallOf(
  attributes: Attributes,
  position: Position | undefined,
): SkillScore | null {
  return attributes.overall ?? computedOverall(attributes, position)
}

/** The quickest edit: one number. Rated groups move together and keep the player's profile. */
export function setOverall(
  attributes: Attributes,
  position: Position | undefined,
  target: SkillScore,
): Attributes {
  const groups = groupsFor(position)
  let next = attributes
  for (const group of groups) {
    if (groupValue(next, group) === null) next = setGroup(next, group, target)
  }
  for (let step = 0; step <= 100; step++) {
    const current = computedOverall(next, position) ?? target
    if (current === target) break
    const by = current < target ? 1 : -1
    for (const group of groups) {
      next = setGroup(next, group, skillScore((groupValue(next, group) ?? target) + by))
    }
  }
  return next
}

/**
 * What moving a detail does to the numbers above it, while editing.
 * `follow`: its group, and so the overall, follow the detail. `keep`: its
 * siblings in the same group move the other way, so the group (and the
 * overall) stay. Groups never move one another: a group is only ever changed
 * by its own slider, its own details or the overall's. An editing choice,
 * never stored with the player. `keep` comes first: it is the default and the
 * first option shown.
 */
export const AttributeLink = z.enum(['keep', 'follow'])
export type AttributeLink = z.infer<typeof AttributeLink>

/**
 * Nudge `movable` one point at a time, all together, until `measure` reads
 * `target` or none can move further that way (each stops at 0 or 100). Each
 * step moves the rounded measure by one at most, so the target is never
 * jumped over.
 */
function nudgeUntil<Key>(
  start: Attributes,
  movable: readonly Key[],
  read: (attributes: Attributes, key: Key) => SkillScore | null,
  write: (attributes: Attributes, key: Key, value: SkillScore) => Attributes,
  measure: (attributes: Attributes) => SkillScore | null,
  target: SkillScore,
): Attributes {
  let next = start
  for (let step = 0; step <= 100; step++) {
    const current = measure(next)
    if (current === null || current === target) break
    const by = current < target ? 1 : -1
    let moved = false
    for (const key of movable) {
      const value = read(next, key)
      if (value === null) continue
      const to = skillScore(value + by)
      if (to === value) continue
      next = write(next, key, to)
      moved = true
    }
    if (!moved) break
  }
  return next
}

/**
 * Set one detail as the link says. With `keep`, its siblings move the other
 * way until the group is back where it was, and so the overall too. Nothing
 * outside the group moves either way.
 */
export function editDetail(
  attributes: Attributes,
  group: AttributeGroup,
  name: AttributeName,
  value: SkillScore,
  link: AttributeLink,
): Attributes {
  const moved = setDetail(attributes, group, name, value)
  const before = groupValue(attributes, group)
  if (link === 'follow' || before === null) return moved
  const siblings = attributesIn(group)
    .map((detail) => detail.name)
    .filter((sibling) => sibling !== name)
  return nudgeUntil(
    moved,
    siblings,
    (from, sibling) => detailValue(from, group, sibling),
    (from, sibling, to) => setDetail(from, group, sibling, to),
    (from) => groupValue(from, group),
    before,
  )
}

/**
 * Someone's attributes, to start another player from. Everything they have
 * comes over as it is; a group the new player's position counts but they were
 * never rated in starts at their overall (at their own position), the way
 * `setOverall` starts an unrated group, so the copy leaves no blank where the
 * new player is read. Nobody rated: nothing to copy.
 */
export function copiedAttributes(
  source: Attributes,
  sourcePosition: Position | undefined,
  targetPosition: Position | undefined,
): Attributes {
  const overall = overallOf(source, sourcePosition)
  if (overall === null) return source
  let next = source
  for (const group of groupsFor(targetPosition)) {
    if (groupValue(next, group) === null) next = setGroup(next, group, overall)
  }
  return next
}

/** One attribute someone can ask about: a whole group, or one of its details. */
export type AttributeRef =
  | { kind: 'group'; group: AttributeGroup }
  | { kind: 'detail'; group: AttributeGroup; name: AttributeName }

/** What names the attribute in messages: the group's or the detail's own key. */
export function attributeKey(ref: AttributeRef): AttributeGroup | AttributeName {
  return ref.kind === 'group' ? ref.group : ref.name
}

/** Whether two references name the same attribute. */
export function sameAttribute(a: AttributeRef, b: AttributeRef): boolean {
  return a.group === b.group && attributeKey(a) === attributeKey(b)
}

/** The value of a group or of a detail, or `null` when nobody rated it. */
export function attributeValue(attributes: Attributes, ref: AttributeRef): SkillScore | null {
  return ref.kind === 'group'
    ? groupValue(attributes, ref.group)
    : detailValue(attributes, ref.group, ref.name)
}

/** One line of an attribute's ranking. */
export type AttributePlace<Id> = { id: Id; value: SkillScore; place: number }

/**
 * Everyone rated for an attribute, best first. Equal scores share a place
 * (1, 2, 2, 4). Whoever was not rated is left out: unknown is not zero.
 */
export function rankByAttribute<Id>(
  entries: Iterable<{ id: Id; attributes: Attributes }>,
  ref: AttributeRef,
): AttributePlace<Id>[] {
  const rated: { id: Id; value: SkillScore }[] = []
  for (const entry of entries) {
    const value = attributeValue(entry.attributes, ref)
    if (value !== null) rated.push({ id: entry.id, value })
  }
  rated.sort((a, b) => b.value - a.value)
  const places: AttributePlace<Id>[] = []
  for (const [index, entry] of rated.entries()) {
    const previous = places.at(-1)
    const place = previous?.value === entry.value ? previous.place : index + 1
    places.push({ ...entry, place })
  }
  return places
}
