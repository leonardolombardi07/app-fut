import { courtPlayedOn, type Court, type CourtId, type Venue, type VenueId } from '@repo/domain'
import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage } from 'react-intl'
import { Button } from '@/components/ui/button'
import { lazySheet } from '@/components/ui/sheet'
import { useMayEditVenue } from '../../-shared/places/court-chips'
import { CourtSummary } from '../../-shared/places/court-format'

/*
 * Under a day's place, wherever a day is set (the Sobre's day sheet, the
 * create-group flow): the court the day is played on, and for whoever may
 * edit the venue, the venue and that court opened for editing in a sheet over
 * the form, which stays as it was.
 */

const venueEditor = lazySheet(() =>
  import('../../-shared/places/venue-details-sheet').then((module) => module.VenueDetailsSheet),
)
const courtEditor = lazySheet(() =>
  import('../../-shared/places/court-edit-sheet').then((module) => module.CourtEditSheet),
)

export function DayCourt({
  venues,
  place,
  testId,
}: {
  venues: readonly Venue[]
  place: { venueId: VenueId; courtId?: CourtId | undefined }
  testId: string
}) {
  const venue = venues.find((row) => row.id === place.venueId)
  /* The court the day is played on: the one named, else the venue's first. */
  const court = venue === undefined ? undefined : courtPlayedOn([place], [venue])
  if (venue === undefined || court === undefined) return null
  return <Facts venue={venue} court={court} named={place.courtId !== undefined} testId={testId} />
}

function Facts({
  venue,
  court,
  named,
  testId,
}: {
  venue: Venue
  court: Court
  /** The day names its court; else the venue's first stands in. */
  named: boolean
  testId: string
}) {
  const editable = useMayEditVenue(venue)
  const [editing, setEditing] = useState<'venue' | 'court' | undefined>(undefined)

  return (
    /* The court's facts belong to the venue, not to the group: changed only through the venue. */
    <div
      className="flex flex-col gap-2 rounded-xl bg-surface-muted px-4 py-3"
      data-testid={`${testId}-court`}
    >
      <div className="flex flex-col gap-1">
        <p className="text-sm font-semibold">
          <FormattedMessage
            id={named ? 'group.slot.court.facts' : 'group.slot.court.first'}
            values={{ court: court.name }}
          />
        </p>
        <CourtSummary court={court} />
      </div>
      {editable ? (
        <div className="-ml-3 flex flex-wrap gap-x-1">
          <Button
            variant="ghost"
            size="sm"
            className="pointer-coarse:min-h-11"
            aria-haspopup="dialog"
            data-testid={`${testId}-edit-venue`}
            {...venueEditor.intent}
            onClick={() => {
              setEditing('venue')
            }}
          >
            <Pencil aria-hidden="true" className="size-4" />
            <FormattedMessage id="places.venue.edit" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="pointer-coarse:min-h-11"
            aria-haspopup="dialog"
            data-testid={`${testId}-edit-court`}
            {...courtEditor.intent}
            onClick={() => {
              setEditing('court')
            }}
          >
            <Pencil aria-hidden="true" className="size-4" />
            <FormattedMessage id="places.court.edit" />
          </Button>
        </div>
      ) : null}
      <venueEditor.Sheet
        venue={venue}
        open={editing === 'venue'}
        onOpenChange={(open) => {
          if (!open) setEditing(undefined)
        }}
      />
      <courtEditor.Sheet
        venue={venue}
        courtId={court.id}
        open={editing === 'court'}
        onOpenChange={(open) => {
          if (!open) setEditing(undefined)
        }}
      />
    </div>
  )
}
