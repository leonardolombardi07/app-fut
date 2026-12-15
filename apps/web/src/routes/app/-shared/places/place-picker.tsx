import {
  type CourtId,
  type GroupId,
  type Venue,
  type VenueId,
  type VenueUse,
  needlesOf,
  venueMatches,
} from '@repo/domain'
import { MapPin, Plus, Search, X } from 'lucide-react'
import { Suspense, useDeferredValue, useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { control } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Segmented } from '@/components/ui/segmented'
import { Sheet, SheetFooter, WhileOpen } from '@/components/ui/sheet'
import { Block, Loading } from '@/components/ui/skeleton'
import { cn } from '@/lib/cn'
import {
  useGroup,
  useGroupDays,
  useGroupVenues,
  useVenueDirectoryPages,
  useVenuesById,
} from '@/lib/data'
import { dot } from '@/lib/punctuation'
import { CourtsSelect } from './court-select'
import { NewVenueSheet } from './new-venue-sheet'
import { VenuePreviewButton } from './venue-preview-sheet'
import { VenuesMap, type VenuePin } from './venues-map'
import { FormatIcon } from './format-icon'

/**
 * The venues a group plays at, the most recently used first: where its
 * peladas were or will be, then its usual days' places. Its latest days
 * only: a venue last used long ago is found by searching.
 */
function useKnownVenues(groupId: GroupId): Venue[] {
  const group = useGroup(groupId)
  const days = useGroupDays(groupId)
  const rows = useGroupVenues(groupId)
  return useMemo(() => {
    const order: VenueId[] = []
    function add(id: VenueId): void {
      if (!order.includes(id)) order.push(id)
    }
    // Until the latest days come, the usual days' places alone.
    for (const session of days.status === 'ready' ? days.sessions : []) {
      add(session.venueId)
      for (const use of session.places ?? []) add(use.venueId)
    }
    for (const slot of group?.slots ?? []) add(slot.venueId)
    return order.flatMap((id) => rows.find((venue) => venue.id === id) ?? [])
  }, [group?.slots, days, rows])
}

function whereOf(venue: Venue): string {
  return [venue.neighborhood, venue.city].filter(Boolean).join(dot)
}

const noVenues: Venue[] = []

/**
 * Drawn only while open or closing: closed, it costs the form nothing. The
 * sheet and its search open at the press; the places wait inside it.
 */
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
  /** The group's places are offered first. None for a championship of no group. */
  groupId: GroupId | undefined
  title?: string
  exclude?: readonly VenueId[]
  value: VenueUse | undefined
  /** A venue and the courts used there, none listed meaning all of them; the venue when a list shows it. */
  onPick: (use: VenueUse, venue: Venue | undefined) => void
}

type View = 'list' | 'map'

/**
 * The group's places first, then the directory's, a page at a time, by what is
 * typed (`venueDirectory`), so the app never holds every venue there is.
 */
function PickerSheet({
  open,
  onOpenChange,
  groupId,
  title,
  exclude,
  value,
  onPick,
}: PlacePickerSheetProps) {
  const intl = useIntl()
  const [query, setQuery] = useState('')
  const [view, setView] = useState<View>('list')
  const [picked, setPicked] = useState<VenueUse | undefined>(value)
  const results = {
    query,
    view,
    picked,
    exclude,
    onPicked: setPicked,
    onPick,
    onAdded: () => {
      setQuery('')
    },
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={title ?? intl.formatMessage({ id: 'places.picker.title' })}
      size="wide"
      phone="full"
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId="place-picker-sheet"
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

        {/* The sheet's width follows the window's, so the window decides. */}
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
        <Suspense fallback={<ResultsSkeleton view={view} />}>
          {groupId === undefined ? (
            <Results {...results} known={noVenues} />
          ) : (
            <GroupResults {...results} groupId={groupId} />
          )}
        </Suspense>
      </div>
    </Sheet>
  )
}

type ResultsProps = {
  query: string
  view: View
  picked: VenueUse | undefined
  exclude: readonly VenueId[] | undefined
  onPicked: (picked: VenueUse) => void
  onPick: (use: VenueUse, venue: Venue | undefined) => void
  /** A venue was put in: the search is cleared so it shows. */
  onAdded: () => void
}

function GroupResults(props: ResultsProps & { groupId: GroupId }) {
  const known = useKnownVenues(props.groupId)
  return <Results {...props} known={known} />
}

/** The list and the map, as `Results` draws them, while the first page comes. */
function ResultsSkeleton({ view }: { view: View }) {
  return (
    <Loading className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div className={cn('flex flex-col gap-2', view === 'map' && 'hidden md:flex')}>
        {Array.from({ length: 5 }, (_, index) => (
          <Block key={index} className="h-16 rounded-xl" />
        ))}
      </div>
      <Block className={cn('h-96', view === 'list' && 'hidden md:block')} />
      <PickerFooter />
    </Loading>
  )
}

/** Both actions; without a handler a button waits disabled, holding its place. */
function PickerFooter({ onNew, onUse }: { onNew?: () => void; onUse?: (() => void) | undefined }) {
  return (
    <SheetFooter>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        <Button variant="ghost" disabled={onNew === undefined} data-testid="place-picker-new" onClick={onNew}>
          <Plus aria-hidden="true" className="size-4" />
          <FormattedMessage id="places.picker.new" />
        </Button>
        <Button disabled={onUse === undefined} data-testid="place-picker-use" onClick={onUse}>
          <FormattedMessage id="places.picker.use" />
        </Button>
      </div>
    </SheetFooter>
  )
}

/** What the search finds, and the footer that acts on it. */
function Results({
  query,
  view,
  picked,
  exclude,
  known,
  onPicked,
  onPick,
  onAdded,
}: ResultsProps & { known: readonly Venue[] }) {
  const intl = useIntl()
  /* While the next words' page comes, the last one stays on screen. */
  const settled = useDeferredValue(query)
  const typed = settled.trim()
  const directory = useVenueDirectoryPages({
    ...(typed === '' ? {} : { text: typed }),
    limit: 20,
  })
  /* The map's code and tiles load only once it is to be seen. */
  const [wide] = useState(() => window.matchMedia('(min-width: 48rem)').matches)
  const [adding, setAdding] = useState(false)

  function pickCourts(venueId: VenueId, courtIds: CourtId[]): void {
    onPicked({ venueId, courtIds })
  }

  function use(): void {
    if (picked !== undefined) onPick(picked, chosen)
  }

  const skip = new Set<string>(exclude ?? [])
  const needles = needlesOf(settled)
  const ours = known.filter((venue) => !skip.has(venue.id) && venueMatches(venue, needles))
  const ourIds = new Set<string>(known.map((venue) => venue.id))
  const others = directory.pages
    .flatMap((page) => page.venues)
    .filter((venue) => !skip.has(venue.id) && !ourIds.has(venue.id))
  const found = [...ours, ...others]
  const pins = found.flatMap((venue): VenuePin[] =>
    venue.location === undefined ? [] : [{ id: venue.id, name: venue.name, point: venue.location }],
  )
  const unmapped = found.length - pins.length
  const chosen = picked === undefined ? undefined : found.find((row) => row.id === picked.venueId)

  function pick(venue: Venue): void {
    if (picked?.venueId === venue.id) return
    /* Every court to start with: a venue with one court has nothing more to choose. */
    pickCourts(venue.id, [])
  }

  function pickId(venueId: VenueId): void {
    const venue = found.find((row) => row.id === venueId)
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
      {/* What was picked and no list shows: the form's place, or one just put in. */}
      {picked === undefined || chosen !== undefined ? null : (
        <Suspense fallback={null}>
          <ul className="flex flex-col gap-2">
            <PickedRow
              picked={picked}
              onCourts={(courtIds) => {
                pickCourts(picked.venueId, courtIds)
              }}
            />
          </ul>
        </Suspense>
      )}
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
      {directory.hasMore ? (
        <Button
          variant="ghost"
          className="self-start"
          disabled={directory.loading}
          data-testid="place-picker-more"
          onClick={directory.more}
        >
          <FormattedMessage id="places.picker.more" />
        </Button>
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
      <PickerFooter
        onNew={() => {
          setAdding(true)
        }}
        onUse={picked === undefined ? undefined : use}
      />
      <NewVenueSheet
        open={adding}
        onOpenChange={setAdding}
        near={picked?.venueId ?? known[0]?.id}
        onCreated={(venueId) => {
          setAdding(false)
          onAdded()
          /* Every court it was put in with: a venue of one court has nothing more to choose. */
          pickCourts(venueId, [])
        }}
      />
    </>
  )
}

/** A picked venue no list shows, looked up by id in the directory. */
function PickedRow({
  picked,
  onCourts,
}: {
  picked: VenueUse
  onCourts: (courtIds: CourtId[]) => void
}) {
  const [venue] = useVenuesById([picked.venueId])
  if (venue === undefined) return null
  return <VenueRow venue={venue} picked={picked} onPick={() => undefined} onCourts={onCourts} />
}

function VenueRow({
  venue,
  picked,
  onPick,
  onCourts,
}: {
  venue: Venue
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
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate font-semibold">{venue.name}</span>
              {/* The formats played there, one icon each: named in the court list below. */}
              {[...new Set(venue.courts.map((court) => court.format))].map((format) => (
                <FormatIcon key={format} format={format} />
              ))}
            </span>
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
          <CourtsSelect
            venue={venue}
            testId="place-picker-court"
            value={picked.courtIds}
            onChange={onCourts}
          />
        </div>
      ) : null}
    </li>
  )
}
