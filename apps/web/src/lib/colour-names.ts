import { namedColour } from '@repo/design-tokens'
import { TeamColour } from '@repo/domain'

/** A team colour from its name, or `undefined` for a name nobody knows. */
export function colourByName(name: string): TeamColour | undefined {
  const hex = namedColour(name)
  return hex === undefined ? undefined : TeamColour.parse(hex)
}
