import { Court, VenueName, type CourtId, type GeoPoint, type VenueId } from '@repo/domain'
import { Crosshair, MapPin, MapPinOff } from 'lucide-react'
import { useId, useMemo, useRef, useState, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { FieldHelp, TextField } from '@/components/ui/field'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { createVenue, useVenues } from '@/lib/data'
import { comma } from '@/lib/punctuation'
import { CourtsEditor, nextCourt, type DraftCourts } from './courts-editor'
import { areaAt, areaNamedIn, areasFor, exactArea, knownAreas, type KnownArea } from './known-areas'
import { PlaceMap } from './place-map'

/** Rio, where the map looks when nothing else says where. */
const fallback: GeoPoint = { lat: -22.9068, lng: -43.1729 }

/**
 * Where the pin is and how it got there: put by hand (a tap, a drag, the
 * centre button), or near a known neighbourhood the address named, which a
 * later address may move again until a hand puts it.
 */
type Pin =
  | { kind: 'none' }
  | { kind: 'near'; point: GeoPoint; area: KnownArea }
  | { kind: 'hand'; point: GeoPoint }

/** Drawn only while open or closing: closed, it costs the screen nothing. */
export function NewVenueSheet(props: ComponentProps<typeof NewVenueSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <NewVenueSheetContent {...props} />
    </WhileOpen>
  )
}

/**
 * Put a venue in the app that is not there yet: its name, where it is (the
 * address and the pin, tied both ways) and its courts. All of it is sent at
 * once, since nobody may change the venue until a group plays there.
 */
function NewVenueSheetContent({
  open,
  onOpenChange,
  near,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** A venue the group knows, to start the city and the map from. */
  near: VenueId | undefined
  /** The venue, and its first court. */
  onCreated: (venueId: VenueId, courtId: CourtId) => void
}) {
  const intl = useIntl()
  /* The name is what everyone types first. */
  const nameField = useRef<HTMLInputElement>(null)
  const formId = useId()
  const venues = useVenues()
  const nearby = venues.find((venue) => venue.id === near)
  const areas = useMemo(() => knownAreas(venues), [venues])
  const [name, setName] = useState('')
  const [neighborhood, setNeighborhood] = useState('')
  const [city, setCity] = useState<string>()
  const [address, setAddress] = useState('')
  const [courts, setCourts] = useState<DraftCourts>(() => [
    nextCourt(intl.formatMessage({ id: 'venue.new.courtName' }), undefined),
  ])
  const [pin, setPin] = useState<Pin>({ kind: 'none' })
  /* Where the map looks while there is no pin: the last area the address named. */
  const [looking, setLooking] = useState<GeoPoint>()
  /* The centre changes with every pan: kept out of state, read on the button. */
  const centre = useRef<GeoPoint>(fallback)
  const [showError, setShowError] = useState(false)
  const [sending, setSending] = useState(false)

  const shownCity = city ?? nearby?.city ?? ''
  const named = VenueName.safeParse(name)
  const parsedCourts = courts.map((court) => Court.safeParse({ ...court, name: court.name.trim() }))
  const valid =
    named.success &&
    neighborhood.trim() !== '' &&
    shownCity.trim() !== '' &&
    parsedCourts.every((parsed) => parsed.success)
  const typed = { neighborhood, city: shownCity, address }
  const suggestions = areasFor(areas, typed).slice(0, 4)
  const around = looking ?? nearby?.location ?? fallback
  const point = pin.kind === 'none' ? undefined : pin.point

  /*
   * The address moved: a neighbourhood it names exactly takes the pin there,
   * unless a hand already put it; a city alone only takes the map there.
   */
  function follow(next: { neighborhood: string; city: string }): void {
    const area = exactArea(areas, next)
    if (area === undefined) return
    setLooking(area.point)
    if (pin.kind === 'hand' || area.neighborhood === undefined) return
    setPin({ kind: 'near', point: area.point, area })
  }

  /** An area picked from the suggestions: its names fill what is empty, and the pin goes there. */
  function pickArea(area: KnownArea): void {
    if (area.neighborhood !== undefined) setNeighborhood(area.neighborhood)
    setCity(area.city)
    setLooking(area.point)
    if (area.neighborhood !== undefined && pin.kind !== 'hand') {
      setPin({ kind: 'near', point: area.point, area })
    }
  }

  /** The pin put by hand: the address takes the neighbourhood it falls in, if it had none. */
  function place(at: GeoPoint): void {
    setPin({ kind: 'hand', point: at })
    const area = areaAt(areas, at)
    if (area?.neighborhood === undefined) return
    if (neighborhood.trim() === '') setNeighborhood(area.neighborhood)
    if (shownCity.trim() === '') setCity(area.city)
  }

  function error(bad: boolean): { error?: string } {
    return showError && bad ? { error: intl.formatMessage({ id: 'venue.new.required' }) } : {}
  }

  const whereLabel = intl.formatMessage({ id: 'places.where' })

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      initialFocus={nameField}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'venue.new.title' })}
      description={intl.formatMessage({ id: 'venue.new.description' })}
      testId="venue-new-sheet"
      footer={
        <Button
          type="submit"
          form={formId}
          fullWidth
          pending={sending}
          data-testid="venue-new-submit"
        >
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
          const sent = parsedCourts.flatMap((parsed) => (parsed.success ? [parsed.data] : []))
          const [first, ...rest] = sent
          if (!valid || first === undefined || sent.length !== courts.length) {
            setShowError(true)
            return
          }
          setSending(true)
          void createVenue({
            name: named.data,
            neighborhood: neighborhood.trim(),
            city: shownCity.trim(),
            ...(address.trim() === '' ? {} : { address: address.trim() }),
            courts: [first, ...rest],
            ...(point === undefined ? {} : { location: point }),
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

        <fieldset className="flex flex-col gap-3 border-t border-border pt-4">
          <legend className="contents">
            <span className="flex items-center gap-1 text-sm font-semibold">
              {whereLabel}
              <FieldHelp
                label={whereLabel}
                help={intl.formatMessage({ id: 'places.where.help' })}
              />
            </span>
          </legend>
          <TextField
            label={intl.formatMessage({ id: 'venue.field.address' })}
            value={address}
            maxLength={120}
            autoComplete="street-address"
            data-testid="venue-new-address"
            onChange={(event) => {
              setAddress(event.target.value)
              /* A street line that names a known neighbourhood takes the map, and a pin no hand put, there. */
              const area = areaNamedIn(areas, { address: event.target.value, city: shownCity })
              if (area === undefined) return
              setLooking(area.point)
              if (pin.kind !== 'hand') setPin({ kind: 'near', point: area.point, area })
            }}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField
              label={intl.formatMessage({ id: 'venue.field.neighborhood' })}
              required
              value={neighborhood}
              maxLength={60}
              data-testid="venue-new-neighborhood"
              onChange={(event) => {
                setNeighborhood(event.target.value)
                follow({ neighborhood: event.target.value, city: shownCity })
              }}
              {...error(neighborhood.trim() === '')}
            />
            <TextField
              label={intl.formatMessage({ id: 'venue.field.city' })}
              required
              value={shownCity}
              maxLength={60}
              data-testid="venue-new-city"
              onChange={(event) => {
                setCity(event.target.value)
                follow({ neighborhood, city: event.target.value })
              }}
              {...error(shownCity.trim() === '')}
            />
          </div>
          {suggestions.length === 0 ? null : (
            <div
              role="group"
              aria-label={intl.formatMessage({ id: 'places.where.suggestions' })}
              className="flex gap-2 overflow-x-auto pb-1"
              data-testid="venue-new-areas"
            >
              {suggestions.map((area) => (
                <Chip
                  key={area.key}
                  active={pin.kind === 'near' && pin.area.key === area.key}
                  className="shrink-0"
                  onClick={() => {
                    pickArea(area)
                  }}
                >
                  <MapPin aria-hidden="true" className="size-4" />
                  {area.neighborhood === undefined
                    ? area.city
                    : [area.neighborhood, area.city].join(comma)}
                </Chip>
              ))}
            </div>
          )}
          <PlaceMap
            className="h-56 sm:h-64"
            point={point}
            around={around}
            onMove={place}
            onCentre={(at) => {
              centre.current = at
            }}
            labels={{
              map: intl.formatMessage({ id: 'places.where.map' }),
              pin: name.trim() === '' ? intl.formatMessage({ id: 'places.where.pin' }) : name,
              zoomIn: intl.formatMessage({ id: 'venue.map.zoomIn' }),
              zoomOut: intl.formatMessage({ id: 'venue.map.zoomOut' }),
            }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <p
              className="min-w-0 flex-1 basis-40 text-sm text-text-muted"
              aria-live="polite"
              data-testid="venue-new-pin"
            >
              {pin.kind === 'none' ? (
                <FormattedMessage id="places.where.pin.none" />
              ) : pin.kind === 'near' ? (
                <FormattedMessage
                  id="places.where.pin.near"
                  values={{ place: pin.area.neighborhood ?? pin.area.city }}
                />
              ) : (
                <FormattedMessage id="places.where.pin.hand" />
              )}
            </p>
            <Button
              size="sm"
              variant="secondary"
              data-testid="venue-new-pin-centre"
              onClick={() => {
                place(centre.current)
              }}
            >
              <Crosshair aria-hidden="true" className="size-4" />
              <FormattedMessage id="venue.map.centre" />
            </Button>
            {pin.kind === 'none' ? null : (
              <Button
                size="sm"
                variant="ghost"
                data-testid="venue-new-pin-remove"
                onClick={() => {
                  setPin({ kind: 'none' })
                }}
              >
                <MapPinOff aria-hidden="true" className="size-4" />
                <FormattedMessage id="venue.map.remove" />
              </Button>
            )}
          </div>
        </fieldset>

        <div className="border-t border-border pt-4">
          <CourtsEditor
            label={intl.formatMessage({ id: 'venue.courts' })}
            testId="venue-new-courts"
            source={{ kind: 'draft', value: courts, onChange: setCourts, showError }}
          />
        </div>
      </form>
    </Sheet>
  )
}
