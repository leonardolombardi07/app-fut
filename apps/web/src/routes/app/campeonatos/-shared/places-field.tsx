import {
  courtsInUse,
  courtTeamSize,
  type Court,
  type GroupId,
  type Venue,
  type VenueUse,
} from '@repo/domain'
import { useIntl } from 'react-intl'
import { VenueUsesField } from '../../-shared/places/venue-uses-field'

/*
 * Stored as a pelada's places are (architecture.md 18 "Places"): the first is
 * the main venue; courts picked at a venue narrow the courts in use there.
 */

/** The main place's court, when it comes to exactly one. */
export function mainCourt(venues: readonly Venue[], uses: readonly VenueUse[]): Court | undefined {
  const [main] = uses
  const venue = main === undefined ? undefined : venues.find((row) => row.id === main.venueId)
  if (main === undefined || venue === undefined) return undefined
  const courts = courtsInUse(venue, main)
  return courts.length === 1 ? courts[0] : undefined
}

export function courtSize(court: Court): number {
  return courtTeamSize(court)
}

export function PlacesField({
  groupId,
  value,
  onChange,
}: {
  /** Absent: a championship of no group, whose places are found by search alone. */
  groupId: GroupId | undefined
  /** The main place first. Empty: no fixed place. */
  value: readonly VenueUse[]
  onChange: (next: VenueUse[]) => void
}) {
  const intl = useIntl()
  return (
    <VenueUsesField
      groupId={groupId}
      value={value}
      onChange={onChange}
      label={intl.formatMessage({ id: 'championship.new.places' })}
      help={intl.formatMessage({ id: 'championship.new.places.help' })}
      main={intl.formatMessage({ id: 'places.main' })}
      testId="championship-place"
    />
  )
}
