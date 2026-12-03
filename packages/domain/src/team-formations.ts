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
 * A team keeps several formations. The first is its default: the one a fresh
 * arrangement of the team (a balance, a suggestion) lines up in. One is in use,
 * the lineup's own; the others are stored beside it (`BoardTeam.formations`).
 * Players keep their slot index from one to another.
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
  /** Every formation, the default first. */
  list: Shape[]
  /** Which one the lineup is in. */
  active: number
}

/** A team's formations as a list, with the one in use. */
export function formationsOf(team: Pick<BoardTeam, 'lineup' | 'formations'>): TeamFormations {
  const own = shapeOfLineup(team.lineup)
  const outfield = team.lineup.slots.length - 1
  const saved = (team.formations?.saved ?? []).filter(
    (shape) => outfieldCount(shape.formation) === outfield,
  )
  const active = Math.min(team.formations?.at ?? 0, saved.length)
  return { list: [...saved.slice(0, active), own, ...saved.slice(active)], active }
}

/** A team with these formations, `active` in use: the lineup takes its shape, the rest are stored. */
function withFormations<Team extends BoardTeam>(team: Team, list: Shape[], active: number): Team {
  const chosen = list[active]
  if (chosen === undefined) return team
  const reshaped = reshapeLineup(team.lineup, chosen.formation)
  const lineup = chosen.spots === undefined ? reshaped : { ...reshaped, spots: chosen.spots }
  const saved = list.filter((_, index) => index !== active)
  const [first, ...rest] = saved
  const next: Team = { ...team, lineup }
  if (first === undefined) delete next.formations
  else next.formations = { saved: [first, ...rest], at: active }
  return next
}

/** Switch to another of the team's formations. */
export function switchFormation<Team extends BoardTeam>(
  team: Team,
  index: number,
): Team | undefined {
  const { list, active } = formationsOf(team)
  if (index === active || list[index] === undefined) return undefined
  return withFormations(team, list, index)
}

/** Keep one more formation and switch to it. Refused past `maxShapes` or for one the team has. */
export function addFormation<Team extends BoardTeam>(
  team: Team,
  formation: Formation,
): Team | undefined {
  const { list } = formationsOf(team)
  if (list.length >= maxShapes) return undefined
  if (outfieldCount(formation) !== team.lineup.slots.length - 1) return undefined
  if (list.some((shape) => formationText(shape.formation) === formationText(formation))) {
    return undefined
  }
  return withFormations(team, [...list, { formation: [...formation] }], list.length)
}

/** Change the formation in use, keeping it where it is in the list. */
export function changeFormation<Team extends BoardTeam>(team: Team, formation: Formation): Team {
  const { list, active } = formationsOf(team)
  const next = list.map((shape, index) =>
    index === active ? { formation: [...formation] } : shape,
  )
  return withFormations(team, next, active)
}

/** Stop keeping a formation. The last one stays; taking the one in use switches to its neighbour. */
export function removeFormation<Team extends BoardTeam>(
  team: Team,
  index: number,
): Team | undefined {
  const { list, active } = formationsOf(team)
  if (list.length <= 1 || list[index] === undefined) return undefined
  const next = list.filter((_, at) => at !== index)
  const stays = index < active ? active - 1 : index === active ? Math.max(0, index - 1) : active
  return withFormations(team, next, Math.min(stays, next.length - 1))
}

/** Make a formation the default: it moves to the front, and the one in use stays in use. */
export function makeDefaultFormation<Team extends BoardTeam>(
  team: Team,
  index: number,
): Team | undefined {
  const { list, active } = formationsOf(team)
  const chosen = list[index]
  if (index === 0 || chosen === undefined) return undefined
  const next = [chosen, ...list.filter((_, at) => at !== index)]
  const stays = active === index ? 0 : active < index ? active + 1 : active
  return withFormations(team, next, stays)
}

/** The formation a fresh arrangement of the team lines up in: its default. */
export function defaultFormationOf(team: Pick<BoardTeam, 'lineup' | 'formations'>): Formation {
  return formationsOf(team).list[0]?.formation ?? team.lineup.formation
}

/**
 * What a team keeps beside its lineup once the lineup is put in its default
 * formation again, as a fresh arrangement does. `undefined`: nothing to keep.
 */
export function formationsAtDefault(
  team: Pick<BoardTeam, 'lineup' | 'formations'>,
): BoardTeam['formations'] {
  const [, first, ...rest] = formationsOf(team).list
  return first === undefined ? undefined : { saved: [first, ...rest], at: 0 }
}
