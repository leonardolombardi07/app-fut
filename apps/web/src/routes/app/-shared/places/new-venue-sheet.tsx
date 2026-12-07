import { Court, VenueName, type CourtId, type GeoPoint, type VenueId } from '@repo/domain'
import { Crosshair, MapPin, MapPinOff, Search } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ComponentProps, type KeyboardEvent } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp, TextField } from '@/components/ui/field'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { createVenue, useVenues } from '@/lib/data'
import { addressAt, searchAddress, type FoundAddress } from '@/lib/geocode'
import { comma } from '@/lib/punctuation'
import { CourtsEditor, nextCourt, type DraftCourts } from './courts-editor'
import { PlaceMap } from './place-map'

/** Rio, where the map looks when nothing else says where. */
const fallback: GeoPoint = { lat: -22.9068, lng: -43.1729 }

/**
 * Where the pin is and how it got there: put by hand (a tap, a drag, the
 * centre button), or at an address found, which a later search may move
 * again until a hand puts it.
 */
type Pin =
  | { kind: 'none' }
  | { kind: 'found'; point: GeoPoint; key: string }
  | { kind: 'hand'; point: GeoPoint }

/** What the address search has to show. */
type Lookup =
  | { kind: 'idle' }
  | { kind: 'searching' }
  | { kind: 'found'; results: FoundAddress[] }
  /* The service did not answer: the pin is put by hand. */
  | { kind: 'offline' }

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
 * address and the pin, tied both ways) and its courts, all sent at once.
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
  const nearby = useVenues().find((venue) => venue.id === near)
  const [name, setName] = useState('')
  const [neighborhood, setNeighborhood] = useState('')
  const [city, setCity] = useState<string>()
  const [address, setAddress] = useState('')
  const [courts, setCourts] = useState<DraftCourts>(() => [
    nextCourt(intl.formatMessage({ id: 'venue.new.courtName' }), undefined),
  ])
  const [pin, setPin] = useState<Pin>({ kind: 'none' })
  /* Where the map looks while there is no pin: the last address found. */
  const [looking, setLooking] = useState<GeoPoint>()
  const [lookup, setLookup] = useState<Lookup>({ kind: 'idle' })
  /* The text last searched, so leaving a field unchanged asks nothing again. */
  const searched = useRef('')
  /* A newer search or reverse lookup makes the one in flight moot. */
  const inFlight = useRef<AbortController | undefined>(undefined)
  /* The centre changes with every pan: kept out of state, read on the button. */
  const centre = useRef<GeoPoint>(fallback)
  const [showError, setShowError] = useState(false)
  const [sending, setSending] = useState(false)

  useEffect(
    () => () => {
      inFlight.current?.abort()
    },
    [],
  )

  const shownCity = city ?? nearby?.city ?? ''
  const named = VenueName.safeParse(name)
  const parsedCourts = courts.map((court) => Court.safeParse({ ...court, name: court.name.trim() }))
  const valid =
    named.success &&
    neighborhood.trim() !== '' &&
    shownCity.trim() !== '' &&
    parsedCourts.every((parsed) => parsed.success)
  const around = looking ?? nearby?.location ?? fallback
  const point = pin.kind === 'none' ? undefined : pin.point
  const query = [address, neighborhood, shownCity]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(comma)

  function fresh(): AbortSignal {
    inFlight.current?.abort()
    const controller = new AbortController()
    inFlight.current = controller
    return controller.signal
  }

  /*
   * Ask where the typed address is: when a field of it is left, on Enter, or
   * by the button. The first answer takes the view, and the pin unless a hand
   * put it; the others are listed to pick from.
   */
  function look(force = false): void {
    if (query.length < 3 || (!force && query === searched.current)) return
    searched.current = query
    const signal = fresh()
    setLookup({ kind: 'searching' })
    void searchAddress(query, signal).then((results) => {
      if (signal.aborted) return
      if (results === undefined) {
        setLookup({ kind: 'offline' })
        return
      }
      setLookup({ kind: 'found', results })
      const [first] = results
      if (first === undefined) return
      setLooking(first.point)
      /* Read at the answer, not at the asking: a hand may have put the pin meanwhile. */
      setPin((now) =>
        now.kind === 'hand' ? now : { kind: 'found', point: first.point, key: first.key },
      )
    })
  }

  /** An address picked from the list: the pin goes there, and its names fill what is empty. */
  function pick(found: FoundAddress): void {
    setLooking(found.point)
    setPin({ kind: 'found', point: found.point, key: found.key })
    fill(found)
    /* The choice is made: the list goes, so the map with the pin is in sight. */
    setLookup({ kind: 'idle' })
  }

  /** Names from the service fill only what was left empty, never what was typed. */
  function fill(found: FoundAddress): void {
    if (found.street !== undefined)
      setAddress((typed) => (typed.trim() === '' ? (found.street ?? '') : typed))
    if (found.neighborhood !== undefined) {
      setNeighborhood((typed) => (typed.trim() === '' ? (found.neighborhood ?? '') : typed))
    }
    if (found.city !== undefined && shownCity.trim() === '') setCity(found.city)
  }

  /** The pin put by hand: the address at that point fills the empty fields, when known. */
  function place(at: GeoPoint): void {
    setPin({ kind: 'hand', point: at })
    if (lookup.kind === 'searching') {
      /* The search in flight is dropped below: leaving a field may ask again. */
      searched.current = ''
      setLookup({ kind: 'idle' })
    }
    if (address.trim() !== '' && neighborhood.trim() !== '' && shownCity.trim() !== '') return
    const signal = fresh()
    void addressAt(at, signal).then((found) => {
      if (signal.aborted || found === undefined) return
      fill(found)
    })
  }

  function onEnter(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key !== 'Enter') return
    /* Enter in the address searches it; it does not send the form. */
    event.preventDefault()
    look(true)
  }

  function error(bad: boolean): { error?: string } {
    return showError && bad ? { error: intl.formatMessage({ id: 'venue.new.required' }) } : {}
  }

  const whereLabel = intl.formatMessage({ id: 'places.where' })
  const results = lookup.kind === 'found' ? lookup.results : []

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      initialFocus={nameField}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'venue.new.title' })}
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
          help={intl.formatMessage({ id: 'venue.new.description' })}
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
            enterKeyHint="search"
            data-testid="venue-new-address"
            onChange={(event) => {
              setAddress(event.target.value)
            }}
            onBlur={() => {
              look()
            }}
            onKeyDown={onEnter}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField
              label={intl.formatMessage({ id: 'venue.field.neighborhood' })}
              required
              value={neighborhood}
              maxLength={60}
              enterKeyHint="search"
              data-testid="venue-new-neighborhood"
              onChange={(event) => {
                setNeighborhood(event.target.value)
              }}
              onBlur={() => {
                look()
              }}
              onKeyDown={onEnter}
              {...error(neighborhood.trim() === '')}
            />
            <TextField
              label={intl.formatMessage({ id: 'venue.field.city' })}
              required
              value={shownCity}
              maxLength={60}
              enterKeyHint="search"
              data-testid="venue-new-city"
              onChange={(event) => {
                setCity(event.target.value)
              }}
              onBlur={() => {
                look()
              }}
              onKeyDown={onEnter}
              {...error(shownCity.trim() === '')}
            />
          </div>
          <Button
            size="sm"
            variant="secondary"
            className="self-start"
            disabled={query.length < 3}
            pending={lookup.kind === 'searching'}
            data-testid="venue-new-search"
            onClick={() => {
              look(true)
            }}
          >
            <Search aria-hidden="true" className="size-4" />
            <FormattedMessage id="places.where.search" />
          </Button>
          <div aria-live="polite" className="flex flex-col gap-1" data-testid="venue-new-results">
            {lookup.kind === 'offline' ? (
              <p className="text-sm text-text-muted">
                <FormattedMessage id="places.where.offline" />
              </p>
            ) : lookup.kind === 'found' && results.length === 0 ? (
              <p className="text-sm text-text-muted">
                <FormattedMessage id="places.where.none" />
              </p>
            ) : null}
            {results.length === 0 ? null : (
              <>
                <ul
                  aria-label={intl.formatMessage({ id: 'places.where.results' })}
                  className="flex flex-col overflow-hidden rounded-xl border border-border"
                >
                  {results.map((found) => {
                    const active = pin.kind === 'found' && pin.key === found.key
                    return (
                      <li key={found.key} className="border-b border-border last:border-b-0">
                        <button
                          type="button"
                          aria-pressed={active}
                          className={cn(
                            'flex min-h-11 w-full cursor-pointer items-start gap-2 px-3 py-2 text-left text-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-action',
                            active && 'bg-surface-muted font-semibold',
                          )}
                          onClick={() => {
                            pick(found)
                          }}
                        >
                          <MapPin
                            aria-hidden="true"
                            className={cn(
                              'mt-0.5 size-4 shrink-0',
                              active ? 'text-action' : 'text-text-muted',
                            )}
                          />
                          <span className="line-clamp-2 min-w-0 flex-1">{found.label}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
                {/* The service's data is OpenStreetMap's, which asks to be named. */}
                <p className="text-xs text-text-muted">
                  <FormattedMessage id="places.where.attribution" />
                </p>
              </>
            )}
          </div>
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
              <FormattedMessage
                id={
                  pin.kind === 'none'
                    ? 'places.where.pin.none'
                    : pin.kind === 'found'
                      ? 'places.where.pin.found'
                      : 'places.where.pin.hand'
                }
              />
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
