import { type Court, type GroupId, type Venue } from '@repo/domain'
import { ChevronRight, MapPin } from 'lucide-react'
import { useId, useState } from 'react'
import { FormattedMessage } from 'react-intl'
import { RequiredMark } from '@/components/ui/field'
import { dot } from '@/lib/punctuation'
import { CourtSelect } from './places/court-select'
import { PlacePickerSheet } from './places/place-picker'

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
 * The venue, picked in the directory (`PlacePickerSheet`: the group's own
 * places first, any other found by searching), then one of its courts: side
 * by side when there is room. A court can never belong to another venue, and
 * a missing one can be put in right here.
 */
export function PlaceSelect({
  groupId,
  venues,
  value,
  onValueChange,
  required = false,
  courtHelp,
}: {
  /** Whose places are offered first; none for a group not created yet. */
  groupId: GroupId | undefined
  /** At least the venue of `value`. */
  venues: readonly Venue[]
  value: Place
  onValueChange: (place: Place, court: Court | undefined) => void
  required?: boolean
  courtHelp?: string
}) {
  const labelId = useId()
  const [picking, setPicking] = useState(false)
  const venue = venues.find((row) => row.id === value.venueId)

  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-3 @md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <span id={labelId} className="text-sm font-semibold">
            <FormattedMessage id="place.label" />
            {required ? <RequiredMark /> : null}
          </span>
          <button
            type="button"
            aria-haspopup="dialog"
            aria-labelledby={labelId}
            aria-describedby={`${labelId}-value`}
            data-testid="place-select"
            className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl border border-border px-3 py-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
            onClick={() => {
              setPicking(true)
            }}
          >
            <MapPin aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
            <span id={`${labelId}-value`} className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-semibold">{venue?.name}</span>
              {venue === undefined ? null : (
                <span className="truncate text-sm text-text-muted">
                  {[venue.neighborhood, venue.city].filter(Boolean).join(dot)}
                </span>
              )}
            </span>
            <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
            <span className="sr-only">
              <FormattedMessage id="places.change" />
            </span>
          </button>
        </div>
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
      <PlacePickerSheet
        open={picking}
        onOpenChange={setPicking}
        groupId={groupId}
        value={{
          venueId: value.venueId,
          courtIds: value.courtId === undefined ? [] : [value.courtId],
        }}
        onPick={(use, picked) => {
          setPicking(false)
          /* One court named, or a venue with one court: that court; else the court is chosen next. */
          const [named, ...more] = use.courtIds
          const [only, ...rest] = picked?.courts ?? []
          const courtId =
            named !== undefined && more.length === 0
              ? named
              : only !== undefined && rest.length === 0
                ? only.id
                : undefined
          onValueChange(
            courtId === undefined ? { venueId: use.venueId } : { venueId: use.venueId, courtId },
            picked?.courts.find((court) => court.id === courtId),
          )
        }}
      />
    </div>
  )
}
