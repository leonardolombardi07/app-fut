import { type CourtId, type Venue } from '@repo/domain'
import { useIntl } from 'react-intl'
import { Sheet } from '@/components/ui/sheet'
import { setCourt } from '@/lib/data'
import { CourtFields } from './courts-editor'

/*
 * One court of a venue, edited live in a sheet over the form that picked it
 * (a group's day), so the form stays as it was. Loaded through `lazySheet`:
 * never import it statically.
 */
export function CourtEditSheet({
  venue,
  courtId,
  open,
  onOpenChange,
}: {
  /** Read live by the caller, so each change shows at once. */
  venue: Venue
  courtId: CourtId
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const intl = useIntl()
  const court = venue.courts.find((row) => row.id === courtId)
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={
        court === undefined
          ? intl.formatMessage({ id: 'places.court.edit' })
          : intl.formatMessage({ id: 'places.court.edit.named' }, { court: court.name })
      }
      kicker={venue.name}
      help={intl.formatMessage({ id: 'places.court.edit.help' })}
      testId="court-edit-sheet"
    >
      {court === undefined ? null : (
        <div className="@container">
          <CourtFields
            court={court}
            live
            error={undefined}
            onChange={(next) => {
              void setCourt({ venueId: venue.id, court: next })
            }}
          />
        </div>
      )}
    </Sheet>
  )
}
