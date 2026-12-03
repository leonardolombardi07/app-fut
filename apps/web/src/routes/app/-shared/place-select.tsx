import { type Court, type Venue } from '@repo/domain'
import { useIntl } from 'react-intl'
import { Combobox } from '@/components/ui/combobox'

export type Place = { venueId: Venue['id']; courtId?: Court['id'] }

/** The court of a place, if it names one. */
export function courtOf(
  venues: readonly Venue[],
  place: { venueId: Venue['id']; courtId?: Court['id'] | undefined },
): Court | undefined {
  return venues
    .find((venue) => venue.id === place.venueId)
    ?.courts.find((court) => court.id === place.courtId)
}

function keyOf(place: Place): string {
  return `${place.venueId}/${place.courtId ?? ''}`
}

/** Venue and court as one choice, so a court can never belong to another venue. */
export function PlaceSelect({
  venues,
  value,
  onValueChange,
  required = false,
}: {
  venues: readonly Venue[]
  value: Place
  onValueChange: (place: Place, court: Court | undefined) => void
  /** Marks the field as required, in a form that cannot be sent without a place. */
  required?: boolean
}) {
  const intl = useIntl()
  const options = venues.flatMap((venue) => [
    ...venue.courts.map((court) => ({
      venue,
      court,
      place: { venueId: venue.id, courtId: court.id },
    })),
    { venue, court: undefined, place: { venueId: venue.id } },
  ])

  return (
    <Combobox
      label={intl.formatMessage({ id: 'place.label' })}
      required={required}
      value={keyOf(value)}
      data-testid="place-select"
      options={options.map(({ venue, court, place }) => ({
        value: keyOf(place),
        group: venue.name,
        label:
          court === undefined
            ? intl.formatMessage({ id: 'place.anyCourt' }, { venue: venue.name })
            : court.playersPerTeam === undefined
              ? intl.formatMessage({ id: 'place.court' }, { venue: venue.name, court: court.name })
              : intl.formatMessage(
                  { id: 'place.courtSize' },
                  { venue: venue.name, court: court.name, size: court.playersPerTeam },
                ),
      }))}
      onValueChange={(key) => {
        const chosen = options.find((option) => keyOf(option.place) === key)
        if (chosen) onValueChange(chosen.place, chosen.court)
      }}
    />
  )
}
