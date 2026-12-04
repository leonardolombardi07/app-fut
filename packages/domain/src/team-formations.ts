import {
  formationText,
  maxShapes,
  outfieldCount,
  reshapeLineup,
  type Formation,
  type Lineup,
  type Shape,
} from './lineup'
import { type BoardTeam } from './session'

/*
 * A team keeps several formations. The first may be its default: the one a
 * fresh arrangement of the team (a balance, a suggestion) lines up in; a team
 * may also have none, and a fresh arrangement then keeps the one in use. One
 * is in use, the lineup's own; the others are stored beside it
 * (`BoardTeam.formations`). Players keep their slot index from one to another.
 *
 * Read tolerantly, like a card order: an index past the end is the end, and a
 * saved formation of another size than the team (it changed size since) is
 * left out, so an edit made elsewhere never makes a team unreadable.
 */

/** The lineup's own shape. */
export function shapeOfLineup(lineup: Lineup): Shape {
  return {
    formation: [...lineup.formation],
    ...(lineup.spots === undefined ? {} : { spots: lineup.spots }),
  }
}

export type TeamFormations = {
  /** Every formation, the default first when there is one. */
  list: Shape[]
  /** Which one the lineup is in. */
  active: number
  /** Whether the first is the default. */
  hasDefault: boolean
}

/** A team's formations as a list, with the one in use. */
export function formationsOf(team: Pick<BoardTeam, 'lineup' | 'formations'>): TeamFormations {
  const own = shapeOfLineup(team.lineup)
  const outfield = team.lineup.slots.length - 1
  const saved = (team.formations?.saved ?? []).filter(
    (shape) => outfieldCount(shape.formation) === outfield,
  )
  const active = Math.min(team.formations?.at ?? 0, saved.length)
  return {
    list: [...saved.slice(0, active), own, ...saved.slice(active)],
    active,
    hasDefault: team.formations?.noDefault !== true,
  }
}

/**
 * A team with these formations, `active` in use: the lineup takes its shape,
 * the rest are stored. With `hasDefault`, the first is the default.
 */
function withFormations<Team extends BoardTeam>(
  team: Team,
  list: Shape[],
  active: number,
  hasDefault: boolean,
): Team {
  const chosen = list[active]
  if (chosen === undefined) return team
  const reshaped = reshapeLineup(team.lineup, chosen.formation)
  const lineup = chosen.spots === undefined ? reshaped : { ...reshaped, spots: chosen.spots }
  const saved = list.filter((_, index) => index !== active)
  const next: Team = { ...team, lineup }
  if (saved.length === 0 && hasDefault) delete next.formations
  else next.formations = { saved, at: active, ...(hasDefault ? {} : { noDefault: true }) }
  return next
}

/** Switch to another of the team's formations. */
export function switchFormation<Team extends BoardTeam>(
  team: Team,
  index: number,
): Team | undefined {
  const { list, active, hasDefault } = formationsOf(team)
  if (index === active || list[index] === undefined) return undefined
  return withFormations(team, list, index, hasDefault)
}

/** Keep one more formation and switch to it. Refused past `maxShapes` or for one the team has. */
export function addFormation<Team extends BoardTeam>(
  team: Team,
  formation: Formation,
): Team | undefined {
  const { list, hasDefault } = formationsOf(team)
  if (list.length >= maxShapes) return undefined
  if (outfieldCount(formation) !== team.lineup.slots.length - 1) return undefined
  if (list.some((shape) => formationText(shape.formation) === formationText(formation))) {
    return undefined
  }
  return withFormations(team, [...list, { formation: [...formation] }], list.length, hasDefault)
}

/**
 * Keep one more formation without switching to it, as when a match's lineup
 * is corrected into a shape the team had not kept: the team's own lineup is
 * the present and stays as it is. Refused past `maxShapes`, for another size
 * than the team's, or for one the team has.
 */
export function keepFormation<Team extends BoardTeam>(team: Team, shape: Shape): Team | undefined {
  const { list, active, hasDefault } = formationsOf(team)
  if (list.length >= maxShapes) return undefined
  if (outfieldCount(shape.formation) !== team.lineup.slots.length - 1) return undefined
  if (list.some((kept) => formationText(kept.formation) === formationText(shape.formation))) {
    return undefined
  }
  const kept: Shape = {
    formation: [...shape.formation],
    ...(shape.spots === undefined ? {} : { spots: shape.spots }),
  }
  return withFormations(team, [...list, kept], active, hasDefault)
}

/** Change the formation in use, keeping it where it is in the list. */
export function changeFormation<Team extends BoardTeam>(team: Team, formation: Formation): Team {
  const { list, active, hasDefault } = formationsOf(team)
  const next = list.map((shape, index) =>
    index === active ? { formation: [...formation] } : shape,
  )
  return withFormations(team, next, active, hasDefault)
}

/**
 * Stop keeping a formation, any of them. The lineup always lines up somehow,
 * so the last one stays. Taking the one in use switches to its neighbour;
 * taking the default leaves the team with none, rather than promoting another
 * nobody chose.
 */
export function removeFormation<Team extends BoardTeam>(
  team: Team,
  index: number,
): Team | undefined {
  const { list, active, hasDefault } = formationsOf(team)
  if (list.length <= 1 || list[index] === undefined) return undefined
  const next = list.filter((_, at) => at !== index)
  const stays = index < active ? active - 1 : index === active ? Math.max(0, index - 1) : active
  return withFormations(team, next, Math.min(stays, next.length - 1), hasDefault && index !== 0)
}

/** Make a formation the default: it moves to the front, and the one in use stays in use. */
export function makeDefaultFormation<Team extends BoardTeam>(
  team: Team,
  index: number,
): Team | undefined {
  const { list, active, hasDefault } = formationsOf(team)
  const chosen = list[index]
  if (chosen === undefined || (index === 0 && hasDefault)) return undefined
  const next = [chosen, ...list.filter((_, at) => at !== index)]
  const stays = active === index ? 0 : active < index ? active + 1 : active
  return withFormations(team, next, stays, true)
}

/** Leave the team with no default formation. */
export function clearDefaultFormation<Team extends BoardTeam>(team: Team): Team | undefined {
  const { list, active, hasDefault } = formationsOf(team)
  return hasDefault ? withFormations(team, list, active, false) : undefined
}

/** The formation a fresh arrangement of the team lines up in: its default, else the one in use. */
export function defaultFormationOf(team: Pick<BoardTeam, 'lineup' | 'formations'>): Formation {
  const { list, hasDefault } = formationsOf(team)
  return (hasDefault ? list[0]?.formation : undefined) ?? team.lineup.formation
}

/**
 * What a team keeps beside its lineup once the lineup is put in its default
 * formation again, as a fresh arrangement does. Without a default the lineup
 * keeps the one in use, so everything is kept as it is. `undefined`: nothing
 * to keep.
 */
export function formationsAtDefault(
  team: Pick<BoardTeam, 'lineup' | 'formations'>,
): BoardTeam['formations'] {
  const { list, hasDefault } = formationsOf(team)
  if (!hasDefault) return team.formations
  const [, first, ...rest] = list
  return first === undefined ? undefined : { saved: [first, ...rest], at: 0 }
}
