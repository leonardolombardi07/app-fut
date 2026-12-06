import { courtTeamSize, type Court } from '@repo/domain'
import { type IntlShape } from 'react-intl'

/**
 * What a court says about the football played on it, in the order people ask:
 * the format, how many a side, the surface and the roof. The last two are left
 * out while nobody has said them.
 */
export function courtFacts(intl: IntlShape, court: Court): string[] {
  return [
    intl.formatMessage({ id: `format.${court.format}` }),
    intl.formatMessage({ id: 'venue.court.size' }, { size: courtTeamSize(court) }),
    ...(court.surface === undefined
      ? []
      : [intl.formatMessage({ id: `venue.surface.${court.surface}` })]),
    ...(court.covered === undefined
      ? []
      : [intl.formatMessage({ id: court.covered ? 'venue.court.covered' : 'venue.court.open' })]),
  ]
}
