import { type Court, type Venue } from '@repo/domain'
import { useIntl } from 'react-intl'
import { Combobox } from '@/components/ui/combobox'
import { CourtSelect } from './places/court-select'

export type Place = { venueId: Venue['id']; courtId?: Court['id'] }

export function courtOf(
  venues: readonly Venue[],
  place: { venueId: Venue['id']; courtId?: Court['id'] | undefined },
): Court | undefined {
  return venues
    .find((venue) => venue.id === place.venueId)
    ?.courts.find((court) => court.id === place.courtId)
}

/**
 * The venue, then one of its courts, each an autocomplete: side by side when
 * there is room. A court can never belong to another venue, and a missing one
 * can be put in right here.
 */
export function PlaceSelect({
  venues,
  value,
  onValueChange,
  required = false,
  courtHelp,
}: {
  venues: readonly Venue[]
  value: Place
  onValueChange: (place: Place, court: Court | undefined) => void
  required?: boolean
  courtHelp?: string
}) {
  const intl = useIntl()
  const venue = venues.find((row) => row.id === value.venueId)

  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-3 @md:grid-cols-2">
        <Combobox
          label={intl.formatMessage({ id: 'place.label' })}
          required={required}
          value={value.venueId}
          data-testid="place-select"
          options={venues.map((row) => ({
            value: row.id,
            label: row.name,
            detail: intl.formatMessage(
              { id: 'places.picker.courts' },
              { count: row.courts.length },
            ),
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
          <CourtSelect
            venue={venue}
            value={value.courtId}
            testId="place-select-court"
            {...(courtHelp === undefined ? {} : { help: courtHelp })}
            onChange={(courtId) => {
              const place =
                courtId === undefined ? { venueId: venue.id } : { venueId: venue.id, courtId }
              onValueChange(place, courtOf(venues, place))
            }}
          />
        )}
      </div>
    </div>
  )
}
