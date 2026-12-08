import { courtTeamSize, type CourtId, type Venue } from '@repo/domain'
import { CircleDashed, Plus } from 'lucide-react'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { Combobox, ComboboxMulti, type ComboboxOption } from '@/components/ui/combobox'
import { NewCourtSheet, useMayEditVenue } from './court-chips'
import { FormatIcon } from './format-icon'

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

const allKey = '-all'

/**
 * Several courts of a venue, by autocomplete, as `VenueUse` stores them: none
 * listed means every court ("Todos os campos"). `fixed` stays in use while
 * others are listed (the day's default court).
 */
export function CourtsSelect({
  venue,
  value,
  onChange,
  fixed,
  label,
  testId = 'courts-select',
}: {
  venue: Venue
  value: readonly CourtId[]
  onChange: (courtIds: CourtId[]) => void
  fixed?: CourtId | undefined
  label?: string
  testId?: string
}) {
  const intl = useIntl()
  const mayAdd = useMayEditVenue(venue)
  const [adding, setAdding] = useState(false)
  const chosen: string[] = value.length === 0 ? [allKey] : [...value]

  const options: ComboboxOption<string>[] = [
    { value: allKey, label: intl.formatMessage({ id: 'places.courts.all' }) },
    ...venue.courts.map((court) => ({
      value: court.id,
      label:
        court.id === fixed
          ? intl.formatMessage({ id: 'places.court.default' }, { court: court.name })
          : court.name,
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

  function pick(next: string[]): void {
    if (next.includes(newKey)) {
      setAdding(true)
      return
    }
    /* "Todos" just picked clears the list; a court picked from "todos" narrows to it. */
    if (next.includes(allKey) && !chosen.includes(allKey)) {
      onChange([])
      return
    }
    const courts = venue.courts.flatMap((court) => (next.includes(court.id) ? [court.id] : []))
    /* The default court stays while others are listed. */
    if (courts.length > 0 && fixed !== undefined && !courts.includes(fixed)) {
      onChange(
        venue.courts.flatMap((court) =>
          court.id === fixed || courts.includes(court.id) ? [court.id] : [],
        ),
      )
      return
    }
    onChange(courts)
  }

  return (
    <>
      <ComboboxMulti
        label={label ?? intl.formatMessage({ id: 'places.courts' }, { venue: venue.name })}
        value={chosen}
        options={options}
        emptyText={intl.formatMessage({ id: 'places.courts.all' })}
        data-testid={testId}
        onValueChange={pick}
      />
      <NewCourtSheet
        open={adding}
        onOpenChange={setAdding}
        venue={venue}
        onCreated={(courtId) => {
          setAdding(false)
          /* Listed courts gain the new one; "todos" already has it. */
          if (value.length > 0) onChange([...value, courtId])
        }}
      />
    </>
  )
}
