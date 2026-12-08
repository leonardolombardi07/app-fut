import { namedColour } from '@repo/design-tokens'
import { TeamColour } from '@repo/domain'

export function colourByName(name: string): TeamColour | undefined {
  const hex = namedColour(name)
  return hex === undefined ? undefined : TeamColour.parse(hex)
}
