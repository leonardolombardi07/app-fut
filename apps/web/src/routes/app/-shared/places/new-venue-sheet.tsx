import {
  VenueName,
  formatTeamSize,
  type CourtId,
  type GameFormat,
  type VenueId,
} from '@repo/domain'
import { useId, useRef, useState, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import { createVenue, useVenues } from '@/lib/data'

const formats: readonly GameFormat[] = ['society', 'futsal', 'campo']
/* A new court starts at its format's usual size; it is then the court's own to change. */
const sizeOf = formatTeamSize

/** Drawn only while open or closing: closed, it costs the screen nothing. */
export function NewVenueSheet(props: ComponentProps<typeof NewVenueSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <NewVenueSheetContent {...props} />
    </WhileOpen>
  )
}

/**
 * Put a venue in the app that is not there yet, with its first court. Only the
 * least needed to play there: the rest is filled in on its page, by anyone in
 * a group that plays there.
 */
function NewVenueSheetContent({
  open,
  onOpenChange,
  near,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** A venue the group knows, to start the city from. */
  near: VenueId | undefined
  /** The venue, and the court it was put in with. */
  onCreated: (venueId: VenueId, courtId: CourtId) => void
}) {
  const intl = useIntl()
  /* The name is what everyone types first. */
  const nameField = useRef<HTMLInputElement>(null)
  const formId = useId()
  const nearby = useVenues().find((venue) => venue.id === near)
  const [name, setName] = useState('')
  const [neighborhood, setNeighborhood] = useState('')
  const [city, setCity] = useState<string>()
  const [address, setAddress] = useState('')
  const [courtName, setCourtName] = useState(() =>
    intl.formatMessage({ id: 'venue.new.courtName' }),
  )
  const [format, setFormat] = useState<GameFormat>('society')
  const [size, setSize] = useState<number>()
  const [showError, setShowError] = useState(false)
  const [sending, setSending] = useState(false)

  const shownCity = city ?? nearby?.city ?? ''
  const named = VenueName.safeParse(name)
  const valid =
    named.success &&
    neighborhood.trim() !== '' &&
    shownCity.trim() !== '' &&
    courtName.trim() !== ''

  function error(bad: boolean): { error?: string } {
    return showError && bad ? { error: intl.formatMessage({ id: 'venue.new.required' }) } : {}
  }

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      initialFocus={nameField}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'venue.new.title' })}
      description={intl.formatMessage({ id: 'venue.new.description' })}
      footer={
        <Button type="submit" form={formId} disabled={sending} data-testid="venue-new-submit">
          <FormattedMessage id="venue.new.submit" />
        </Button>
      }
    >
      <form
        noValidate
        id={formId}
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          /*
           * Opened from inside another form (a place picker in the new-pelada
           * drawer), a submit bubbles up the React tree to that form too.
           */
          event.stopPropagation()
          if (!valid) {
            setShowError(true)
            return
          }
          setSending(true)
          const courtSize = size ?? sizeOf[format]
          void createVenue({
            name: named.data,
            neighborhood: neighborhood.trim(),
            city: shownCity.trim(),
            ...(address.trim() === '' ? {} : { address: address.trim() }),
            court: {
              name: courtName.trim(),
              format,
              playersPerTeam: courtSize,
            },
          }).then((created) => {
            setSending(false)
            if (created !== undefined) onCreated(created.venueId, created.courtId)
          })
        }}
      >
        <TextField
          label={intl.formatMessage({ id: 'venue.field.name' })}
          required
          value={name}
          maxLength={60}
          ref={nameField}
          data-testid="venue-new-name"
          onChange={(event) => {
            setName(event.target.value)
          }}
          {...error(!named.success)}
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField
            label={intl.formatMessage({ id: 'venue.field.neighborhood' })}
            required
            value={neighborhood}
            maxLength={60}
            onChange={(event) => {
              setNeighborhood(event.target.value)
            }}
            {...error(neighborhood.trim() === '')}
          />
          <TextField
            label={intl.formatMessage({ id: 'venue.field.city' })}
            required
            value={shownCity}
            maxLength={60}
            onChange={(event) => {
              setCity(event.target.value)
            }}
            {...error(shownCity.trim() === '')}
          />
        </div>
        <TextField
          label={intl.formatMessage({ id: 'venue.field.address' })}
          value={address}
          maxLength={120}
          onChange={(event) => {
            setAddress(event.target.value)
          }}
        />
        {/* A venue holds courts: the first one comes with it, the others from its page or a picker. */}
        <h3 className="border-t border-border pt-4 text-sm font-semibold">
          <FormattedMessage id="venue.new.court" />
        </h3>
        <TextField
          label={intl.formatMessage({ id: 'places.court.new.name' })}
          required
          value={courtName}
          maxLength={40}
          data-testid="venue-new-court-name"
          onChange={(event) => {
            setCourtName(event.target.value)
          }}
          {...error(courtName.trim() === '')}
        />
        <Segmented
          label={intl.formatMessage({ id: 'venue.court.format' })}
          showLabel
          required
          value={format}
          onValueChange={(next) => {
            setFormat(next)
            setSize(undefined)
          }}
          options={formats.map((value) => ({
            value,
            label: intl.formatMessage({ id: `format.${value}` }),
          }))}
        />
        <Stepper
          label={intl.formatMessage({ id: 'rules.size' })}
          required
          decreaseLabel={intl.formatMessage({ id: 'team.size.less' })}
          increaseLabel={intl.formatMessage({ id: 'team.size.more' })}
          min={2}
          max={11}
          value={size ?? sizeOf[format]}
          onValueChange={setSize}
        />
      </form>
    </Sheet>
  )
}
