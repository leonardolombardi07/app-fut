import { type Person } from './person'
import { type Player } from './player'

/*
 * The shown value of a Player (docs/design/person-player.md, section 2.4):
 * one function every reader goes through, the server's lists and named
 * queries and the web's reads of the rows a subject holds alike.
 */

/** The traits of who someone is: the Person's while linked; an unlinked Player's own record. */
export const identityTraits = [
  'firstName',
  'lastName',
  'photo',
  'birthDate',
  'adultFrom',
  'ageBand',
  'country',
  'heightCm',
  'weightKg',
  'club',
  'contact',
] as const satisfies readonly (keyof Player & keyof Person)[]

/**
 * The traits of how someone plays and what a group calls them: the Person's
 * value is the default, a linked Player's own value overrides it inside its
 * group (design section 2.4).
 */
export const playingTraits = [
  'nickname',
  'position',
  'otherPositions',
  'foot',
  'weakFoot',
  'skillMoves',
] as const satisfies readonly (keyof Player & keyof Person)[]

/**
 * A Player as every reader shows it (design section 2.4, "the shown value"):
 * a linked Player shows its Person's names and who they are, and its own
 * playing values over the Person's defaults; an unlinked Player is its own
 * record. The account is the Person's. The code shows only on the Player
 * whose id is the Person's (P1's web app reads its own code there).
 */
export function shownPlayer(player: Player, person: Person | undefined): Player {
  if (person === undefined) return player
  const shown: Record<string, unknown> = { ...player }
  for (const trait of identityTraits) {
    const value = person[trait]
    if (value === undefined) Reflect.deleteProperty(shown, trait)
    else shown[trait] = value
  }
  for (const trait of playingTraits) {
    if (player[trait] === undefined && person[trait] !== undefined) shown[trait] = person[trait]
  }
  if (sameId(player.id, person.id) && person.code !== undefined) shown.code = person.code
  else Reflect.deleteProperty(shown, 'code')
  return shown as Player
}

/** An account holder's Player that kept the Person's id: the brands differ, the values may not. */
function sameId(a: string, b: string): boolean {
  return a === b
}
