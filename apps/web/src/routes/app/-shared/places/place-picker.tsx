import { type Court, type GroupId, type Venue, type VenueId } from '@repo/domain'
import { ChevronRight, MapPin, Plus, Search, X } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { Chrome, control } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Segmented } from '@/components/ui/segmented'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { useGroup, useSessions, useVenues } from '@/lib/data'
import { dot } from '@/lib/punctuation'
import { needlesOf, normalize } from '@/lib/search'
import { courtOf, type Place } from '../place-select'
import { NewVenueSheet } from './new-venue-sheet'
import { VenuesMap, type VenuePin } from './venues-map'

/**
 * The venues a group plays at, the most recently used first: where its
 * peladas were or will be, then its usual days' places.
 */
function useGroupVenues(groupId: GroupId): VenueId[] {
  const group = useGroup(groupId)
  const sessions = useSessions(groupId)
  return useMemo(() => {
    const order: VenueId[] = []
    function add(id: VenueId): void {
      if (!order.includes(id)) order.push(id)
    }
    const newest = [...sessions]
      .filter((session) => session.status !== 'cancelled')
      .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
    for (const session of newest) {
      add(session.venueId)
      for (const use of session.places ?? []) add(use.venueId)
    }
    for (const slot of group?.slots ?? []) add(slot.venueId)
    return order
  }, [group?.slots, sessions])
}

/** Where a venue is, as a line under its name. */
function whereOf(venue: Venue): string {
  return [venue.neighborhood, venue.city].filter(Boolean).join(dot)
}

/** A search finds a venue by its name, neighbourhood, city or street. */
function matches(venue: Venue, needles: readonly string[]): boolean {
  if (needles.length === 0) return true
  const text = normalize(
    [venue.name, venue.neighborhood, venue.city, venue.address ?? ''].join(' '),
  )
  return needles.every((needle) => text.includes(needle))
}

type PlacePickerProps = {
  /** The group the place is for: its places are offered first. */
  groupId: GroupId
  /** `undefined`: nothing picked yet. */
  value: Place | undefined
  onValueChange: (place: Place, court: Court | undefined) => void
  /** Names the field. Default "Local". */
  label?: string
  /** An explanation behind a "?" beside the label. */
  help?: string
  required?: boolean
  error?: string
  /** Venues not to offer, e.g. those already chosen elsewhere in the form. */
  exclude?: readonly VenueId[]
  /** Whether a court is picked too, or only the venue. Default true. */
  courts?: boolean
  testId?: string
}

/**
 * Where something is played: a field that shows the place, and opens a
 * picker with the group's places first, a search over every venue, a map of
 * their pins and a way to put a new one in the app. A side sheet from tablet
 * width up, a full-screen sheet on phones.
 */
export function PlacePicker({
  groupId,
  value,
  onValueChange,
  label,
  help,
  required = false,
  error,
  exclude,
  courts = true,
  testId = 'place-picker',
}: PlacePickerProps) {
  const intl = useIntl()
  const id = useId()
  const labelId = useId()
  const valueId = useId()
  const venues = useVenues()
  const [open, setOpen] = useState(false)
  const venue = value === undefined ? undefined : venues.find((row) => row.id === value.venueId)
  const court = value === undefined ? undefined : courtOf(venues, value)
  const shownLabel = label ?? intl.formatMessage({ id: 'place.label' })

  return (
    <>
      <Chrome
        id={id}
        labelId={labelId}
        label={shownLabel}
        required={required}
        {...(help === undefined ? {} : { help })}
        {...(error === undefined ? {} : { error })}
      >
        <button
          id={id}
          type="button"
          aria-haspopup="dialog"
          aria-labelledby={`${labelId} ${valueId}`}
          aria-invalid={error !== undefined || undefined}
          data-testid={testId}
          className={cn(
            control,
            'flex min-h-14 cursor-pointer items-center gap-3 py-2 text-left hover:border-text-muted',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action',
          )}
          onClick={() => {
            setOpen(true)
          }}
        >
          <MapPin aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
          <span id={valueId} className="flex min-w-0 flex-1 flex-col">
            {venue === undefined ? (
              <span className="text-text-muted">
                <FormattedMessage id="places.picker.placeholder" />
              </span>
            ) : (
              <>
                <span className="truncate font-semibold">{venue.name}</span>
                <span className="truncate text-sm text-text-muted">
                  {[
                    courts
                      ? court === undefined
                        ? intl.formatMessage({ id: 'places.picker.anyCourtLine' })
                        : court.name
                      : undefined,
                    whereOf(venue),
                  ]
                    .filter(Boolean)
                    .join(dot)}
                </span>
              </>
            )}
          </span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
        </button>
      </Chrome>
      <PlacePickerSheet
        open={open}
        onOpenChange={setOpen}
        groupId={groupId}
        value={value}
        courts={courts}
        {...(exclude === undefined ? {} : { exclude })}
        title={shownLabel}
        onPick={(place, picked) => {
          setOpen(false)
          onValueChange(place, picked)
        }}
      />
    </>
  )
}

/** Drawn only while open or closing: closed, it costs the form nothing. */
export function PlacePickerSheet(props: PlacePickerSheetProps) {
  return (
    <WhileOpen open={props.open}>
      <PickerSheet {...props} />
    </WhileOpen>
  )
}

type PlacePickerSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  groupId: GroupId
  value: Place | undefined
  onPick: (place: Place, court: Court | undefined) => void
  /** The sheet's title. Default "Escolher local". */
  title?: string
  exclude?: readonly VenueId[]
  courts?: boolean
}

type View = 'list' | 'map'

/**
 * The picker itself, for a form with its own way to open it (e.g. "Adicionar
 * outro local"). On a phone the list and the map take turns; with room they
 * sit side by side and follow each other.
 */
function PickerSheet({
  open,
  onOpenChange,
  groupId,
  value,
  onPick,
  title,
  exclude,
  courts = true,
}: PlacePickerSheetProps) {
  const intl = useIntl()
  const venues = useVenues()
  const known = useGroupVenues(groupId)
  const [query, setQuery] = useState('')
  const [view, setView] = useState<View>('list')
  /* The map's code and tiles load only once it is to be seen. */
  const [wide] = useState(() => window.matchMedia('(min-width: 48rem)').matches)
  const [picked, setPicked] = useState<Place | undefined>(value)
  const [adding, setAdding] = useState(false)

  const needles = needlesOf(query)
  const offered = venues.filter((venue) => !(exclude ?? []).includes(venue.id))
  const found = offered.filter((venue) => matches(venue, needles))
  const ours = known.flatMap((venueId) => found.find((venue) => venue.id === venueId) ?? [])
  const others = found
    .filter((venue) => !known.includes(venue.id))
    .sort((a, b) => a.name.localeCompare(b.name))
  const pins = found.flatMap((venue): VenuePin[] =>
    venue.location === undefined ? [] : [{ id: venue.id, name: venue.name, point: venue.location }],
  )
  const unmapped = found.length - pins.length
  const chosen = picked === undefined ? undefined : venues.find((row) => row.id === picked.venueId)

  function pick(venue: Venue): void {
    if (picked?.venueId === venue.id) return
    /* A venue with one court has no court to choose. */
    const [only, ...rest] = venue.courts
    setPicked(
      courts && only !== undefined && rest.length === 0
        ? { venueId: venue.id, courtId: only.id }
        : { venueId: venue.id },
    )
  }

  function pickId(venueId: VenueId): void {
    const venue = venues.find((row) => row.id === venueId)
    if (venue) pick(venue)
  }

  function row(venue: Venue) {
    return (
      <VenueRow
        key={venue.id}
        venue={venue}
        picked={picked?.venueId === venue.id ? picked : undefined}
        courts={courts}
        onPick={() => {
          pick(venue)
        }}
        onCourt={(courtId) => {
          setPicked(courtId === undefined ? { venueId: venue.id } : { venueId: venue.id, courtId })
        }}
      />
    )
  }

  const list = (
    <div className="flex flex-col gap-4" data-testid="place-picker-list">
      {ours.length === 0 ? null : (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-text-muted">
            <FormattedMessage id="places.picker.group" />
          </h3>
          <ul className="flex flex-col gap-2">{ours.map(row)}</ul>
        </section>
      )}
      {others.length === 0 ? null : (
        <section className="flex flex-col gap-2">
          {ours.length === 0 ? null : (
            <h3 className="text-sm font-semibold text-text-muted">
              <FormattedMessage id="places.picker.others" />
            </h3>
          )}
          <ul className="flex flex-col gap-2">{others.map(row)}</ul>
        </section>
      )}
      {found.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="places.picker.none" />
        </p>
      ) : null}
    </div>
  )

  const map = (
    <div className="flex flex-col gap-2">
      <VenuesMap
        className="h-96"
        pins={pins}
        selected={picked?.venueId}
        onSelect={pickId}
        labels={{
          map: intl.formatMessage({ id: 'places.picker.map' }),
          pin: (venue) => intl.formatMessage({ id: 'places.picker.pin' }, { venue }),
          zoomIn: intl.formatMessage({ id: 'venue.map.zoomIn' }),
          zoomOut: intl.formatMessage({ id: 'venue.map.zoomOut' }),
        }}
      />
      {unmapped === 0 ? null : (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="places.picker.unmapped" values={{ count: unmapped }} />
        </p>
      )}
    </div>
  )

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={onOpenChange}
        title={title ?? intl.formatMessage({ id: 'places.picker.title' })}
        size="wide"
        phone="full"
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        testId="place-picker-sheet"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <Button
              variant="ghost"
              data-testid="place-picker-new"
              onClick={() => {
                setAdding(true)
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              <FormattedMessage id="places.picker.new" />
            </Button>
            <Button
              disabled={picked === undefined}
              data-testid="place-picker-use"
              onClick={() => {
                if (picked === undefined) return
                onPick(picked, courtOf(venues, picked))
              }}
            >
              <FormattedMessage id="places.picker.use" />
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-text-muted"
            />
            <input
              type="search"
              value={query}
              aria-label={intl.formatMessage({ id: 'places.picker.search' })}
              placeholder={intl.formatMessage({ id: 'places.picker.search' })}
              autoComplete="off"
              enterKeyHint="search"
              data-testid="place-picker-search"
              className={cn(control, 'min-h-12 pr-12 pl-12')}
              onChange={(event) => {
                setQuery(event.target.value)
              }}
            />
            {query === '' ? null : (
              <IconButton
                label={intl.formatMessage({ id: 'places.picker.clear' })}
                className="absolute top-1/2 right-1 -translate-y-1/2"
                onClick={() => {
                  setQuery('')
                }}
              >
                <X aria-hidden="true" />
              </IconButton>
            )}
          </div>

          {/*
            A phone shows one at a time; from tablet width the sheet has room
            for the list and the map side by side. The sheet's width follows
            the window's, so the window decides.
          */}
          <div className="md:hidden">
            <Segmented
              label={intl.formatMessage({ id: 'places.picker.view' })}
              value={view}
              onValueChange={setView}
              options={[
                { value: 'list', label: intl.formatMessage({ id: 'places.picker.view.list' }) },
                { value: 'map', label: intl.formatMessage({ id: 'places.picker.view.map' }) },
              ]}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className={cn(view === 'map' && 'hidden md:block')}>{list}</div>
            <div
              className={cn(
                'flex flex-col gap-3 md:sticky md:top-0 md:self-start',
                view === 'list' && 'hidden md:flex',
              )}
            >
              {wide || view === 'map' ? map : null}
              {/* On a phone the map hides the list: what was picked on it is said under it. */}
              {chosen === undefined || picked === undefined ? null : (
                <ul className="flex flex-col md:hidden">
                  <VenueRow
                    venue={chosen}
                    picked={picked}
                    courts={courts}
                    onPick={() => undefined}
                    onCourt={(courtId) => {
                      setPicked(
                        courtId === undefined
                          ? { venueId: chosen.id }
                          : { venueId: chosen.id, courtId },
                      )
                    }}
                  />
                </ul>
              )}
            </div>
          </div>
        </div>
      </Sheet>
      <NewVenueSheet
        open={adding}
        onOpenChange={setAdding}
        near={picked?.venueId ?? known[0]}
        onCreated={(venueId, courtId) => {
          setAdding(false)
          setQuery('')
          setPicked(courtId === undefined ? { venueId } : { venueId, courtId })
        }}
      />
    </>
  )
}

/**
 * One venue in the list: the whole row picks it. Picked, it opens its courts
 * as chips, "to be decided" first.
 */
function VenueRow({
  venue,
  picked,
  courts,
  onPick,
  onCourt,
}: {
  venue: Venue
  /** The place, when this venue is the one picked. */
  picked: Place | undefined
  courts: boolean
  onPick: () => void
  onCourt: (courtId: Court['id'] | undefined) => void
}) {
  const intl = useIntl()
  const active = picked !== undefined
  const courtsId = useId()
  return (
    <li
      className={cn(
        'flex flex-col rounded-xl border-2 transition-colors',
        active ? 'border-action' : 'border-border',
      )}
      data-testid={`place-picker-venue-${venue.id}`}
    >
      <button
        type="button"
        aria-pressed={active}
        className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
        onClick={onPick}
      >
        <MapPin
          aria-hidden="true"
          className={cn('size-5 shrink-0', active ? 'text-action' : 'text-text-muted')}
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-semibold">{venue.name}</span>
          <span className="truncate text-sm text-text-muted">
            {[
              whereOf(venue),
              intl.formatMessage({ id: 'places.picker.courts' }, { count: venue.courts.length }),
            ].join(dot)}
          </span>
        </span>
      </button>
      {active && courts ? (
        <div className="flex flex-col gap-2 px-3 pb-3">
          <span id={courtsId} className="text-sm font-semibold">
            <FormattedMessage id="places.picker.court" values={{ venue: venue.name }} />
          </span>
          <div role="group" aria-labelledby={courtsId} className="flex flex-wrap gap-2">
            <Chip
              active={picked.courtId === undefined}
              onClick={() => {
                onCourt(undefined)
              }}
            >
              <FormattedMessage id="places.picker.anyCourt" />
            </Chip>
            {venue.courts.map((court) => (
              <Chip
                key={court.id}
                active={picked.courtId === court.id}
                data-testid={`place-picker-court-${court.id}`}
                onClick={() => {
                  onCourt(court.id)
                }}
              >
                {court.playersPerTeam === undefined
                  ? court.name
                  : intl.formatMessage(
                      { id: 'places.picker.courtSize' },
                      { court: court.name, size: court.playersPerTeam },
                    )}
              </Chip>
            ))}
          </div>
        </div>
      ) : null}
    </li>
  )
}
