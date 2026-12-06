import {
  formatTeamSize,
  maxPlaces,
  type Court,
  type GroupId,
  type Venue,
  type VenueId,
  type VenueUse,
} from '@repo/domain'
import { ChevronRight, MapPin, Plus, X } from 'lucide-react'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { FieldHelp } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { useVenues } from '@/lib/data'
import { type Place } from '../../-shared/place-select'
import { PlacePickerSheet } from '../../-shared/places/place-picker'

/*
 * Where a new championship is played: one place or several, each a venue and
 * the courts used there. Stored as a pelada's places are (architecture.md
 * section 18, "Places"): the first is the main venue, and a court picked at it
 * narrows the courts in use to that one; no court picked means all of them.
 */

/** The courts a use names, or the venue's only court. */
function courtsOf(venue: Venue, use: VenueUse): Court[] {
  if (use.courtIds.length === 0) return venue.courts.length === 1 ? venue.courts : []
  return use.courtIds.flatMap((id) => venue.courts.find((court) => court.id === id) ?? [])
}

/**
 * The court the championship is mostly played on: the main place's, when it
 * names exactly one. Its size and format are where the rules start from.
 */
export function mainCourt(venues: readonly Venue[], uses: readonly VenueUse[]): Court | undefined {
  const [main] = uses
  const venue = main === undefined ? undefined : venues.find((row) => row.id === main.venueId)
  if (main === undefined || venue === undefined) return undefined
  const courts = courtsOf(venue, main)
  return courts.length === 1 ? courts[0] : undefined
}

/** How many play a side on a court: what it is usually played with, else its format's size. */
export function courtSize(court: Court): number {
  return court.playersPerTeam ?? formatTeamSize[court.format]
}

function useOf(place: Place): VenueUse {
  return { venueId: place.venueId, courtIds: place.courtId === undefined ? [] : [place.courtId] }
}

function placeOf(use: VenueUse): Place {
  const [only, ...rest] = use.courtIds
  return only !== undefined && rest.length === 0
    ? { venueId: use.venueId, courtId: only }
    : { venueId: use.venueId }
}

/** The courts of a place in use, as the line under its name. */
function courtsLine(intl: IntlShape, venue: Venue, use: VenueUse): string {
  const courts = courtsOf(venue, use)
  const [only] = courts
  if (courts.length === 1 && only !== undefined) {
    return intl.formatMessage(
      { id: 'places.picker.courtSize' },
      { court: only.name, size: courtSize(only) },
    )
  }
  if (use.courtIds.length === 0) return intl.formatMessage({ id: 'places.courts.all' })
  return intl.formatMessage(
    { id: 'places.courts.some' },
    { count: courts.length, total: venue.courts.length },
  )
}

/** Which place the picker is choosing: one already listed, or one more. */
type Editing = { kind: 'closed' } | { kind: 'change'; venueId: VenueId } | { kind: 'add' }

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
  const labelId = useId()
  const venues = useVenues()
  const [editing, setEditing] = useState<Editing>({ kind: 'closed' })
  const label = intl.formatMessage({ id: 'championship.new.places' })
  const listed = value.flatMap((use) => {
    const venue = venues.find((row) => row.id === use.venueId)
    return venue === undefined ? [] : [{ use, venue }]
  })
  const full = value.length >= maxPlaces
  const current =
    editing.kind === 'change' ? value.find((use) => use.venueId === editing.venueId) : undefined

  function pick(place: Place): void {
    const use = useOf(place)
    if (editing.kind === 'change') {
      onChange(value.map((row) => (row.venueId === editing.venueId ? use : row)))
    } else {
      onChange([...value, use])
    }
    setEditing({ kind: 'closed' })
  }

  return (
    <div className="flex flex-col gap-2" role="group" aria-labelledby={labelId}>
      <div className="flex items-center gap-1">
        <span id={labelId} className="text-sm font-semibold">
          {label}
        </span>
        <FieldHelp
          label={label}
          help={intl.formatMessage({ id: 'championship.new.places.help' })}
        />
      </div>
      {listed.length === 0 ? null : (
        <ol className="flex flex-col gap-2" data-testid="championship-places">
          {listed.map(({ use, venue }, index) => (
            <li
              key={use.venueId}
              className="flex min-h-14 items-center gap-1 rounded-xl border border-border pr-1"
            >
              <button
                type="button"
                aria-haspopup="dialog"
                data-testid={`championship-place-${String(index + 1)}`}
                className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl py-2 pl-3 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
                onClick={() => {
                  setEditing({ kind: 'change', venueId: use.venueId })
                }}
              >
                <MapPin aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-semibold">{venue.name}</span>
                    {index === 0 && listed.length > 1 ? (
                      <Badge>
                        <FormattedMessage id="places.main" />
                      </Badge>
                    ) : null}
                  </span>
                  <span className="truncate text-sm text-text-muted">
                    {courtsLine(intl, venue, use)}
                  </span>
                </span>
                <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
                <span className="sr-only">
                  <FormattedMessage id="championship.new.places.change" />
                </span>
              </button>
              <IconButton
                label={intl.formatMessage({ id: 'places.remove' }, { venue: venue.name })}
                data-testid={`championship-place-remove-${String(index + 1)}`}
                onClick={() => {
                  onChange(value.filter((row) => row.venueId !== use.venueId))
                }}
              >
                <X aria-hidden="true" className="size-4" />
              </IconButton>
            </li>
          ))}
        </ol>
      )}
      {full ? null : (
        <Button
          variant="secondary"
          className="self-start"
          data-testid="championship-place-add"
          onClick={() => {
            setEditing({ kind: 'add' })
          }}
        >
          <Plus aria-hidden="true" className="size-4" />
          <FormattedMessage id={listed.length === 0 ? 'places.add' : 'places.add.other'} />
        </Button>
      )}
      <PlacePickerSheet
        open={editing.kind !== 'closed'}
        onOpenChange={(open) => {
          if (!open) setEditing({ kind: 'closed' })
        }}
        groupId={groupId}
        value={current === undefined ? undefined : placeOf(current)}
        title={intl.formatMessage({
          id:
            editing.kind === 'add' && listed.length > 0
              ? 'places.add.other'
              : 'places.picker.title',
        })}
        exclude={value.filter((use) => use.venueId !== current?.venueId).map((use) => use.venueId)}
        onPick={pick}
      />
    </div>
  )
}
