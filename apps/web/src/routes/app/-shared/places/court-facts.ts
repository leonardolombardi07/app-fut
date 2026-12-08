import { courtTeamSize, type Court } from '@repo/domain'
import { type IntlShape } from 'react-intl'

/**
 * In the order people ask: the format, how many a side, the surface and the
 * roof. The last two are left out while nobody has said them. For plain text
 * only (a label, a search detail); on screen `CourtSummary` shows the format
 * with its icon.
 */
export function courtFacts(intl: IntlShape, court: Court): string[] {
  return [
    intl.formatMessage({ id: `format.${court.format}` }),
    intl.formatMessage({ id: 'venue.court.size' }, { size: courtTeamSize(court) }),
    ...courtDetails(intl, court),
  ]
}

/** What a court is besides how it is played: its surface and roof, while known. */
export function courtDetails(intl: IntlShape, court: Court): string[] {
  return [
    ...(court.surface === undefined
      ? []
      : [intl.formatMessage({ id: `venue.surface.${court.surface}` })]),
    ...(court.covered === undefined
      ? []
      : [intl.formatMessage({ id: court.covered ? 'venue.court.covered' : 'venue.court.open' })]),
  ]
}
