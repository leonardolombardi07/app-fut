import {
  courtsInUse,
  maxPlaces,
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
import { dot } from '@/lib/punctuation'
import { PlacePickerSheet } from './place-picker'
import { VenuePreviewButton } from './venue-preview-sheet'

/*
 * Where a new pelada or championship is played, as a list: each row a venue
 * (the "local") and the courts used there (the "campos"), the first being the
 * main one. The common case is one row with one court, picked in one step;
 * more courts are more chips in the same picker, more venues more rows.
 */

/** The courts of a place in use, as the line under its name. */
export function courtsLine(intl: IntlShape, venue: Venue, use: VenueUse): string {
  const courts = courtsInUse(venue, use)
  const [only] = courts
  if (courts.length === 1 && only !== undefined) {
    return only.playersPerTeam === undefined
      ? only.name
      : intl.formatMessage(
          { id: 'places.picker.courtSize' },
          { court: only.name, size: only.playersPerTeam },
        )
  }
  if (use.courtIds.length === 0) {
    return intl.formatMessage({ id: 'places.courts.allOf' }, { count: venue.courts.length })
  }
  return courts.map((court) => court.name).join(dot)
}

/** Which place the picker is choosing: one already listed, or one more. */
type Editing = { kind: 'closed' } | { kind: 'change'; venueId: VenueId } | { kind: 'add' }

export function VenueUsesField({
  groupId,
  value,
  onChange,
  label,
  help,
  main,
  error,
  testId,
}: {
  groupId: GroupId
  /** The main place first. */
  value: readonly VenueUse[]
  onChange: (next: VenueUse[]) => void
  label: string
  help: string
  /** What the first place is called once there are more: "Principal", "Padrao". */
  main: string
  error?: string | undefined
  testId: string
}) {
  const intl = useIntl()
  const labelId = useId()
  const venues = useVenues()
  const [editing, setEditing] = useState<Editing>({ kind: 'closed' })
  const listed = value.flatMap((use) => {
    const venue = venues.find((row) => row.id === use.venueId)
    return venue === undefined ? [] : [{ use, venue }]
  })
  const full = value.length >= maxPlaces
  const current =
    editing.kind === 'change' ? value.find((use) => use.venueId === editing.venueId) : undefined

  function pick(use: VenueUse): void {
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
        <FieldHelp label={label} help={help} />
      </div>
      {listed.length === 0 ? null : (
        <ol className="flex flex-col gap-2" data-testid={testId}>
          {listed.map(({ use, venue }, index) => (
            <li
              key={use.venueId}
              className="flex min-h-16 items-center gap-1 rounded-xl border border-border pr-1"
            >
              <button
                type="button"
                aria-haspopup="dialog"
                data-testid={`${testId}-${String(index + 1)}`}
                className="flex min-h-16 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl py-2 pl-3 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
                onClick={() => {
                  setEditing({ kind: 'change', venueId: use.venueId })
                }}
              >
                <MapPin aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-semibold">{venue.name}</span>
                    {index === 0 && listed.length > 1 ? <Badge>{main}</Badge> : null}
                  </span>
                  <span className="truncate text-sm text-text-muted">
                    {courtsLine(intl, venue, use)}
                  </span>
                </span>
                <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
                <span className="sr-only">
                  <FormattedMessage id="places.change" />
                </span>
              </button>
              <VenuePreviewButton venue={venue} testId={`${testId}-open-${String(index + 1)}`} />
              <IconButton
                label={intl.formatMessage({ id: 'places.remove' }, { venue: venue.name })}
                data-testid={`${testId}-remove-${String(index + 1)}`}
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
      {error === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {full ? null : (
        <Button
          variant={listed.length === 0 ? 'primary' : 'ghost'}
          size={listed.length === 0 ? 'base' : 'sm'}
          className="self-start"
          data-testid={`${testId}-add`}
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
        value={current}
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
