import { type Court } from '@repo/domain'
import { type IntlShape } from 'react-intl'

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
