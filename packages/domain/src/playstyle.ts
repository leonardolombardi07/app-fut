import { z } from 'zod'
import { lineOf, type Line, type Position } from './player'

/*
 * Playstyles: what a player is known for, beyond the numbers. They are the
 * organizers' view in one group, like attributes, and feed nothing: no rating,
 * no balancing. A few say more than many, so there is a cap.
 */

export const Playstyle = z.enum([
  'maestro',
  'finisher',
  'provider',
  'trickster',
  'rocket',
  'cannon',
  'longPasser',
  'engine',
  'wall',
  'sheriff',
  'aerial',
  'shotStopper',
  'sweeperKeeper',
])
export type Playstyle = z.infer<typeof Playstyle>

/** At most this many per player and group. */
export const playstyleLimit = 3

export const Playstyles = z
  .array(Playstyle)
  .max(playstyleLimit)
  .refine((list) => new Set(list).size === list.length, 'A playstyle is listed once')
export type Playstyles = z.infer<typeof Playstyles>

/** Which lines a playstyle is usually seen in: the picker offers these first. */
const suits: Record<Playstyle, readonly Line[]> = {
  maestro: ['midfielder'],
  finisher: ['forward'],
  provider: ['midfielder', 'forward'],
  trickster: ['forward', 'midfielder'],
  rocket: ['forward', 'defender'],
  cannon: ['forward', 'midfielder'],
  longPasser: ['midfielder', 'defender'],
  engine: ['midfielder'],
  wall: ['defender'],
  sheriff: ['defender'],
  aerial: ['defender', 'forward'],
  shotStopper: ['goalkeeper'],
  sweeperKeeper: ['goalkeeper'],
}

/** Every playstyle, those usual for the position first; the catalog order otherwise. */
export function playstylesFor(position: Position): readonly Playstyle[] {
  const all = Playstyle.options
  const line = lineOf(position)
  return [
    ...all.filter((style) => suits[style].includes(line)),
    ...all.filter((style) => !suits[style].includes(line)),
  ]
}
