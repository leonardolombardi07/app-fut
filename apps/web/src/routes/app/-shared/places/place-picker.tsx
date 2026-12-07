import { type CourtId, type GroupId, type Venue, type VenueId, type VenueUse } from '@repo/domain'
import { MapPin, Plus, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { control } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Segmented } from '@/components/ui/segmented'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { useGroup, useSessions, useVenues } from '@/lib/data'
import { dot } from '@/lib/punctuation'
import { needlesOf, normalize } from '@/lib/search'
import { CourtChips } from './court-chips'
import { NewVenueSheet } from './new-venue-sheet'
import { VenuePreviewButton } from './venue-preview-sheet'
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

/** Drawn only while open or closing: closed, it costs the form nothing. */
export function PlacePickerSheet(props: PlacePickerSheetProps) {
  const { groupId } = props
  return (
    <WhileOpen open={props.open}>
      {groupId === undefined ? (
        <PickerSheet {...props} known={[]} />
      ) : (
        <GroupPickerSheet {...props} groupId={groupId} />
      )}
    </WhileOpen>
  )
}

/** The picker for a group: its venues first. */
function GroupPickerSheet(props: PlacePickerSheetProps & { groupId: GroupId }) {
  const known = useGroupVenues(props.groupId)
  return <PickerSheet {...props} known={known} />
}

type PlacePickerSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The group the place is for: its places are offered first. None for a championship of no group. */
  groupId: GroupId | undefined
  /** The sheet's title. Default "Escolher local". */
  title?: string
  exclude?: readonly VenueId[]
  /** The venue and courts already chosen, when changing them. */
  value: VenueUse | undefined
  /** A venue and the courts used there, none listed meaning all of them. */
  onPick: (use: VenueUse) => void
}

type View = 'list' | 'map'

/**
 * The picker itself, for a form with its own way to open it (e.g. "Adicionar
 * outro local"). On a phone the list and the map take turns; with room they
 * sit side by side and follow each other. The venue comes first, then the
 * courts used there as chips under it.
 */
function PickerSheet({
  open,
  onOpenChange,
  title,
  exclude,
  known,
  value,
  onPick,
}: PlacePickerSheetProps & { known: readonly VenueId[] }) {
  const intl = useIntl()
  const venues = useVenues()
  const [query, setQuery] = useState('')
  const [view, setView] = useState<View>('list')
  /* The map's code and tiles load only once it is to be seen. */
  const [wide] = useState(() => window.matchMedia('(min-width: 48rem)').matches)
  const [picked, setPicked] = useState<VenueUse | undefined>(value)
  const [adding, setAdding] = useState(false)

  function pickCourts(venueId: VenueId, courtIds: CourtId[]): void {
    setPicked({ venueId, courtIds })
  }

  function use(): void {
    if (picked !== undefined) onPick(picked)
  }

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
    /* Every court to start with: a venue with one court has nothing more to choose. */
    pickCourts(venue.id, [])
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
        onPick={() => {
          pick(venue)
        }}
        onCourts={(courtIds) => {
          pickCourts(venue.id, courtIds)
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
            <Button disabled={picked === undefined} data-testid="place-picker-use" onClick={use}>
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
                    onPick={() => undefined}
                    onCourts={(courtIds) => {
                      pickCourts(chosen.id, courtIds)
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
        onCreated={(venueId) => {
          setAdding(false)
          setQuery('')
          /* Every court it was put in with: a venue of one court has nothing more to choose. */
          pickCourts(venueId, [])
        }}
      />
    </>
  )
}

/**
 * One venue in the list: the whole row picks it. Picked, it opens its courts
 * as chips, "all of them" first.
 */
function VenueRow({
  venue,
  picked,
  onPick,
  onCourts,
}: {
  venue: Venue
  /** The venue and courts, when this venue is the one picked. */
  picked: VenueUse | undefined
  onPick: () => void
  onCourts: (courtIds: CourtId[]) => void
}) {
  const intl = useIntl()
  const active = picked !== undefined
  return (
    <li
      className={cn(
        'flex flex-col rounded-xl border-2 transition-colors',
        active ? 'border-action' : 'border-border',
      )}
      data-testid={`place-picker-venue-${venue.id}`}
    >
      <div className="flex items-center gap-1 pr-1">
        <button
          type="button"
          aria-pressed={active}
          className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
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
        <VenuePreviewButton venue={venue} />
      </div>
      {active ? (
        <div className="px-3 pb-3">
          <CourtChips
            venue={venue}
            testId="place-picker-court"
            selection={{ kind: 'many', value: picked.courtIds, onChange: onCourts }}
          />
        </div>
      ) : null}
    </li>
  )
}
