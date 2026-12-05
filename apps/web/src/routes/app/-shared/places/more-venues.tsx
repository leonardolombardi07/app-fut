import { maxPlaces, type Venue, type VenueId } from '@repo/domain'
import { MapPin, Plus, X } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { ComboboxMenu } from '@/components/ui/combobox'
import { IconButton } from '@/components/ui/icon-button'

/**
 * The venues a new pelada or championship also plays at, besides its main
 * one. The common case is none and costs one quiet button; each venue comes
 * with all its courts, narrowed later in the places editor.
 */
export function MoreVenues({
  venues,
  main,
  value,
  onChange,
}: {
  venues: readonly Venue[]
  /** The main venue, never offered again here. */
  main: VenueId
  value: readonly VenueId[]
  onChange: (next: VenueId[]) => void
}) {
  const intl = useIntl()
  const listed = value.flatMap((id) => venues.find((venue) => venue.id === id) ?? [])
  const unused = venues.filter((venue) => venue.id !== main && !value.includes(venue.id))
  /* The main venue counts against the most a pelada or championship may use. */
  const full = listed.length + 1 >= maxPlaces

  return (
    <div className="flex flex-col gap-2" data-testid="more-venues">
      {listed.length === 0 ? null : (
        <ul
          aria-label={intl.formatMessage({ id: 'places.others' })}
          className="flex flex-col gap-1"
        >
          {listed.map((venue) => (
            <li
              key={venue.id}
              className="flex min-h-11 items-center gap-2 rounded-xl border border-border pl-3"
              data-testid={`more-venues-${venue.id}`}
            >
              <MapPin aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{venue.name}</span>
              <IconButton
                label={intl.formatMessage({ id: 'places.remove' }, { venue: venue.name })}
                onClick={() => {
                  onChange(value.filter((id) => id !== venue.id))
                }}
              >
                <X aria-hidden="true" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      {unused.length === 0 || full ? null : (
        <ComboboxMenu
          label={intl.formatMessage({ id: 'places.add.other' })}
          options={unused.map((venue) => ({ value: venue.id, label: venue.name }))}
          value={undefined}
          testId="more-venues-add"
          onValueChange={(venueId) => {
            onChange([...value, venueId])
          }}
          trigger={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="self-start"
              data-testid="more-venues-add"
            >
              <Plus aria-hidden="true" className="size-4" />
              <FormattedMessage id="places.add.other" />
            </Button>
          }
        />
      )}
    </div>
  )
}
