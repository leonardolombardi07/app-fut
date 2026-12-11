import {
  groupValue,
  groupsFor,
  overallOf,
  editGroup,
  setOverall,
  type AttributeGroup,
  type Attributes,
  type Membership,
  type Player,
  type Position,
  type Rating,
  type SkillScore,
} from '@repo/domain'

/** The one number a scale shows: the overall, or one group of attributes. */
export type ScaleAttribute = 'overall' | AttributeGroup

/** Someone on the scale, as the table's draft has them now. */
export type ScalePerson = {
  player: Player
  membership: Membership
  /** With the draft laid over what is stored. */
  attributes: Attributes
  /** What is stored. */
  saved: Attributes
  pending: boolean
  /** Someone else saved this player after the draft touched them. */
  conflict: boolean
  rating: Rating | undefined
}

export type ScaleEntry = { person: ScalePerson; value: SkillScore | null }

export function valueOn(
  attributes: Attributes,
  position: Position | undefined,
  attribute: ScaleAttribute,
): SkillScore | null {
  return attribute === 'overall'
    ? overallOf(attributes, position)
    : groupValue(attributes, attribute)
}

/** Whether the number is part of who the player is on the pitch: a keeper's pace is not. */
export function countsOn(position: Position | undefined, attribute: ScaleAttribute): boolean {
  return attribute === 'overall' || groupsFor(position).includes(attribute)
}

/**
 * The one move of the scale, whatever the hand (drag, tap, buttons, keys):
 * the domain's own edit of that number, so a detailed group keeps its shape.
 * The overall moves only itself, and a group never moves the stored overall
 * ("Geral fica", "One scale" in architecture.md).
 */
export function placedOn(
  attributes: Attributes,
  position: Position | undefined,
  attribute: ScaleAttribute,
  score: SkillScore,
): Attributes {
  return attribute === 'overall'
    ? setOverall(attributes, score)
    : editGroup(attributes, attribute, score, 'keep', position)
}

/** The scale never shows less than this, so the band is in sight even in a tight group. */
const always = { top: 89, bottom: 62 }

/** Every rung to draw, highest first: the band, stretched to hold whoever is outside it. */
export function rungsFor(values: readonly number[]): number[] {
  const top = Math.min(100, Math.max(always.top, ...values.map((value) => value + 1)))
  const bottom = Math.max(0, Math.min(always.bottom, ...values.map((value) => value - 1)))
  return Array.from({ length: top - bottom + 1 }, (_, index) => top - index)
}
