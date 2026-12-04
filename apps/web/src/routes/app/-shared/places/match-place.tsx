import {
  hasChoiceOfPlace,
  placeCourts,
  samePlace,
  type MatchPlace,
  type Places,
  type Venue,
} from '@repo/domain'
import { ChevronDown, MapPin } from 'lucide-react'
import { useIntl } from 'react-intl'
import { ComboboxMenu, type ComboboxOption } from '@/components/ui/combobox'
import { cn } from '@/lib/cn'
import { placeKey, placeLabel } from './place-label'

/**
 * Where a match is, as one quiet line: the common case (the default) costs
 * nothing to read past. With somewhere else to choose and `onChange`, the
 * line opens the places in use.
 */
export function MatchPlaceLine({
  venues,
  places,
  value,
  onChange,
  className,
  testId = 'match-place',
}: {
  venues: readonly Venue[]
  /** The session's places, the default first. */
  places: Places
  value: MatchPlace | undefined
  /** Absent: shown, not changed. */
  onChange?: ((place: MatchPlace) => void) | undefined
  className?: string
  testId?: string
}) {
  const intl = useIntl()
  const listed = placeCourts(venues, places)
  /* One venue in use: the court alone says where. */
  const courtOnly = listed.length === 1 && listed[0]?.venue.id === value?.venueId
  const main = places.main
  const isDefault = main !== undefined && samePlace(value, main)
  const label =
    value === undefined
      ? intl.formatMessage({ id: 'places.match.unknown' })
      : (placeLabel(intl, venues, value, courtOnly) ??
        intl.formatMessage({ id: 'places.match.unknown' }))
  const text = isDefault ? intl.formatMessage({ id: 'places.at.default' }, { place: label }) : label
  const changeable = onChange !== undefined && hasChoiceOfPlace(venues, places)

  const line = (
    <>
      <MapPin aria-hidden="true" className="size-4 shrink-0" />
      <span className="min-w-0 truncate">{text}</span>
    </>
  )
  const look = cn(
    'inline-flex max-w-full items-center gap-1.5 text-sm',
    isDefault ? 'text-text-muted' : 'font-semibold text-text',
    className,
  )

  if (!changeable) {
    return (
      <p className={look} data-testid={testId}>
        <span className="sr-only">{intl.formatMessage({ id: 'places.match.label' })}</span>
        {line}
      </p>
    )
  }

  const options: ComboboxOption<string>[] = listed.flatMap(({ venue, courts }) => [
    ...courts.map((court) => {
      const place = { venueId: venue.id, courtId: court.id }
      return {
        value: placeKey(place),
        group: venue.name,
        label:
          main !== undefined && samePlace(place, main)
            ? intl.formatMessage({ id: 'places.at.default' }, { place: court.name })
            : court.name,
      }
    }),
    {
      value: placeKey({ venueId: venue.id }),
      group: venue.name,
      label: intl.formatMessage({ id: 'places.at.anyCourt' }, { venue: venue.name }),
    },
  ])
  const byKey = new Map(
    listed.flatMap(({ venue, courts }) => [
      ...courts.map((court): [string, MatchPlace] => [
        placeKey({ venueId: venue.id, courtId: court.id }),
        { venueId: venue.id, courtId: court.id },
      ]),
      [placeKey({ venueId: venue.id }), { venueId: venue.id }] as [string, MatchPlace],
    ]),
  )

  return (
    <ComboboxMenu
      label={intl.formatMessage({ id: 'places.match.label' })}
      options={options}
      value={value === undefined ? undefined : placeKey(value)}
      testId={testId}
      onValueChange={(key) => {
        const place = byKey.get(key)
        if (place !== undefined && !samePlace(place, value)) onChange(place)
      }}
      trigger={
        <button
          type="button"
          data-testid={testId}
          aria-label={intl.formatMessage({ id: 'places.match.change' }, { place: text })}
          className={cn(look, '-mx-2 min-h-11 rounded-full px-2 hover:bg-surface-muted md:min-h-9')}
        >
          {line}
          <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
        </button>
      }
    />
  )
}
