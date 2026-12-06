import { type Court, type Venue } from '@repo/domain'
import { useIntl } from 'react-intl'
import { Combobox } from '@/components/ui/combobox'
import { CourtChips } from './places/court-chips'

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

/**
 * A venue, then a court there, as two fields: the venue from a list, its
 * courts as chips under it ("a definir" first), so a court can never belong
 * to another venue and a missing one can be put in right here.
 */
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
  const venue = venues.find((row) => row.id === value.venueId)

  return (
    <div className="flex flex-col gap-3">
      <Combobox
        label={intl.formatMessage({ id: 'place.label' })}
        required={required}
        value={value.venueId}
        data-testid="place-select"
        options={venues.map((row) => ({
          value: row.id,
          label: row.name,
          detail: intl.formatMessage({ id: 'places.picker.courts' }, { count: row.courts.length }),
        }))}
        onValueChange={(venueId) => {
          const next = venues.find((row) => row.id === venueId)
          if (next === undefined) return
          /* A venue with one court has no court to choose. */
          const [only, ...rest] = next.courts
          const courtId = only !== undefined && rest.length === 0 ? only.id : undefined
          onValueChange(
            courtId === undefined ? { venueId } : { venueId, courtId },
            courtId === undefined ? undefined : only,
          )
        }}
      />
      {venue === undefined ? null : (
        <CourtChips
          venue={venue}
          testId="place-select-court"
          selection={{
            kind: 'one',
            value: value.courtId,
            onChange: (courtId) => {
              const place =
                courtId === undefined ? { venueId: venue.id } : { venueId: venue.id, courtId }
              onValueChange(place, courtOf(venues, place))
            },
          }}
        />
      )}
    </div>
  )
}
