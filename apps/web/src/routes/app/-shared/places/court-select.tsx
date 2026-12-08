import { courtTeamSize, type CourtId, type Venue } from '@repo/domain'
import { CircleDashed, Plus } from 'lucide-react'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { NewCourtSheet, useMayEditVenue } from './court-chips'
import { FormatIcon } from './court-format'

/* Option values that are not courts. A court id never takes either. */
const anyKey = '-any'
const newKey = '-new'

/**
 * One court of a venue, by autocomplete: each court with its format's icon,
 * and the format and size as its detail. "A definir" leaves it open, and
 * whoever may edit the venue adds a missing court from the list's end.
 */
export function CourtSelect({
  venue,
  value,
  onChange,
  label,
  help,
  required = false,
  testId = 'court-select',
}: {
  venue: Venue
  /** Absent: not said ("a definir"). */
  value: CourtId | undefined
  onChange: (courtId: CourtId | undefined) => void
  label?: string
  help?: string
  required?: boolean
  testId?: string
}) {
  const intl = useIntl()
  const mayAdd = useMayEditVenue(venue)
  const [adding, setAdding] = useState(false)

  const options: ComboboxOption<string>[] = [
    {
      value: anyKey,
      label: intl.formatMessage({ id: 'places.picker.anyCourt' }),
      icon: <CircleDashed className="size-4 text-text-muted" />,
    },
    ...venue.courts.map((court) => ({
      value: court.id,
      label: court.name,
      media: <FormatIcon format={court.format} />,
      detail: intl.formatMessage(
        { id: 'places.court.option' },
        {
          format: intl.formatMessage({ id: `format.${court.format}` }),
          size: courtTeamSize(court),
        },
      ),
    })),
    ...(mayAdd
      ? [
          {
            value: newKey,
            label: intl.formatMessage({ id: 'places.court.new' }),
            icon: <Plus className="size-4" />,
          },
        ]
      : []),
  ]

  return (
    <>
      <Combobox
        label={label ?? intl.formatMessage({ id: 'places.picker.court' }, { venue: venue.name })}
        {...(help === undefined ? {} : { help })}
        required={required}
        value={value ?? anyKey}
        options={options}
        data-testid={testId}
        onValueChange={(next) => {
          if (next === newKey) {
            setAdding(true)
            return
          }
          if (next === anyKey) {
            onChange(undefined)
            return
          }
          const court = venue.courts.find((row) => row.id === next)
          if (court !== undefined) onChange(court.id)
        }}
      />
      <NewCourtSheet
        open={adding}
        onOpenChange={setAdding}
        venue={venue}
        onCreated={(courtId) => {
          setAdding(false)
          onChange(courtId)
        }}
      />
    </>
  )
}
