import { Venue } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { useIntl } from 'react-intl'
import { TextField } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import { editVenue } from '@/lib/data'

/*
 * A venue's name and where it is, each field saved on leaving it. Opened from
 * the venue's page and from the forms that pick a venue (a group's day), always
 * through `lazySheet`: never import it statically.
 */

type DetailField = 'name' | 'neighborhood' | 'city' | 'address'

const detailLabel: Record<DetailField, MessageKey> = {
  name: 'venue.field.name',
  neighborhood: 'venue.field.neighborhood',
  city: 'venue.field.city',
  address: 'venue.field.address',
}

const detailSchema = {
  name: Venue.shape.name,
  neighborhood: Venue.shape.neighborhood,
  city: Venue.shape.city,
  address: Venue.shape.address.unwrap(),
} as const

const fields: readonly DetailField[] = ['name', 'address', 'neighborhood', 'city']

export function VenueDetailsSheet({
  venue,
  open,
  onOpenChange,
}: {
  /** Read live by the caller, so a change from elsewhere shows at once. */
  venue: Venue
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'venue.details.edit' })}
      help={intl.formatMessage({ id: 'venue.details.hint' })}
      testId="venue-details-sheet"
    >
      <div className="flex flex-col gap-4">
        {fields.map((field) => {
          const current = venue[field] ?? ''
          return (
            <TextField
              key={`${field}:${current}`}
              label={intl.formatMessage({ id: detailLabel[field] })}
              required={field !== 'address'}
              defaultValue={current}
              maxLength={field === 'address' ? 120 : 60}
              data-testid={`venue-${field}`}
              onBlur={(event) => {
                const text = event.target.value.trim()
                if (text === current) return
                if (field === 'address' && text === '') {
                  void editVenue({ venueId: venue.id, address: null })
                  return
                }
                const parsed = detailSchema[field].safeParse(text)
                if (!parsed.success) {
                  event.target.value = current
                  return
                }
                void editVenue({ venueId: venue.id, [field]: parsed.data })
              }}
            />
          )
        })}
      </div>
    </Sheet>
  )
}
