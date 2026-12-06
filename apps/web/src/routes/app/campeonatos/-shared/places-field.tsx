import {
  courtsInUse,
  formatTeamSize,
  type Court,
  type GroupId,
  type Venue,
  type VenueUse,
} from '@repo/domain'
import { useIntl } from 'react-intl'
import { VenueUsesField } from '../../-shared/places/venue-uses-field'

/*
 * Where a new championship is played: one place or several, each a venue and
 * the courts used there. Stored as a pelada's places are (architecture.md
 * section 18, "Places"): the first is the main venue; courts picked at a venue
 * narrow the courts in use there, none picked meaning all of them.
 */

/**
 * The court the championship is mostly played on: the main place's, when it
 * comes to exactly one. Its size and format are where the rules start from.
 */
export function mainCourt(venues: readonly Venue[], uses: readonly VenueUse[]): Court | undefined {
  const [main] = uses
  const venue = main === undefined ? undefined : venues.find((row) => row.id === main.venueId)
  if (main === undefined || venue === undefined) return undefined
  const courts = courtsInUse(venue, main)
  return courts.length === 1 ? courts[0] : undefined
}

/** How many play a side on a court: what it is usually played with, else its format's size. */
export function courtSize(court: Court): number {
  return court.playersPerTeam ?? formatTeamSize[court.format]
}

export function PlacesField({
  groupId,
  value,
  onChange,
}: {
  groupId: GroupId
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
