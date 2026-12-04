import { type MatchPlace, type Venue } from '@repo/domain'
import { type IntlShape } from 'react-intl'

/**
 * A place in words. Where every place is at one venue (`courtOnly`), the
 * court alone says it; an unknown venue says nothing.
 */
export function placeLabel(
  intl: IntlShape,
  venues: readonly Venue[],
  place: MatchPlace,
  courtOnly = false,
): string | undefined {
  const venue = venues.find((row) => row.id === place.venueId)
  if (venue === undefined) return undefined
  const court = venue.courts.find((row) => row.id === place.courtId)
  if (court === undefined) {
    return intl.formatMessage({ id: 'places.at.anyCourt' }, { venue: venue.name })
  }
  return courtOnly
    ? court.name
    : intl.formatMessage({ id: 'places.at' }, { venue: venue.name, court: court.name })
}

/** The key of a place in a list of choices. */
export function placeKey(place: MatchPlace): string {
  return `${place.venueId}/${place.courtId ?? ''}`
}
