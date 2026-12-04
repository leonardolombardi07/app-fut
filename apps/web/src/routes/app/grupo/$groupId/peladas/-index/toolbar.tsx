import { type VenueId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import {
  ArrowDownUp,
  CalendarDays,
  ChevronDown,
  Gauge,
  Goal,
  MapPin,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Chip, chipClass } from '@/components/ui/chip'
import { ComboboxMenu } from '@/components/ui/combobox'
import { cn } from '@/lib/cn'
import { colon } from '@/lib/punctuation'
import { CountBadge } from '../../../../-shared/data-table/count-badge'
import { ExpandingSearch } from '../../../../-shared/data-table/expanding-search'
import { FiltersButton } from '../../../../-shared/data-table/filters-button'
import { type Filters, type Show, type Sort } from './filters'
import { StripArrows } from '@/components/ui/strip-arrows'

const sorts: readonly { value: Sort; label: MessageKey; icon: LucideIcon }[] = [
  { value: 'date', label: 'sessions.sort.date', icon: CalendarDays },
  { value: 'level', label: 'sessions.sort.level', icon: Gauge },
  { value: 'goals', label: 'sessions.sort.goals', icon: Goal },
  { value: 'players', label: 'sessions.sort.players', icon: Users },
]

const shows: readonly { value: Show; label: MessageKey }[] = [
  { value: 'all', label: 'sessions.show.all' },
  { value: 'upcoming', label: 'sessions.upcoming' },
  { value: 'open', label: 'sessions.open' },
  { value: 'past', label: 'sessions.past' },
]

const anyVenue = 'any'

/**
 * Search, filters and order for the list of days, in one line: the count
 * as a badge on the left, the search and the filters on the right. On a
 * narrow toolbar the search is an icon that opens leftwards into the field
 * and the filters wait behind one icon in a sheet; from 2xl up they sit
 * inline as a row of chips.
 */
export function Toolbar({
  filters,
  onChange,
  venues,
  count,
}: {
  filters: Filters
  onChange: (next: Partial<Filters>) => void
  /** The places this group has played at. A choice only when there is more than one. */
  venues: readonly { id: VenueId; name: string }[]
  /** How many days match, said as it changes. */
  count: number
}) {
  const intl = useIntl()
  const sort = sorts.find((option) => option.value === filters.sort) ?? sorts[0]
  const venue = venues.find((option) => option.id === filters.venue)

  /* The same filters inline on a wide toolbar and in the sheet behind one icon on a narrow one. */
  const chips = (
    <>
      {sort ? (
        <ComboboxMenu
          label={intl.formatMessage({ id: 'sessions.sort' })}
          testId="sessions-sort"
          value={filters.sort}
          options={sorts.map((option) => ({
            value: option.value,
            label: intl.formatMessage({ id: option.label }),
            icon: <option.icon className="size-4" />,
          }))}
          onValueChange={(value) => {
            onChange({ sort: value })
          }}
          trigger={
            <button
              type="button"
              className={cn(chipClass(false), 'shrink-0')}
              data-testid="sessions-sort"
            >
              <ArrowDownUp aria-hidden="true" className="size-4" />
              <span className="sr-only">
                {intl.formatMessage({ id: 'sessions.sort' })}
                {colon}
              </span>
              <FormattedMessage id={sort.label} />
              <ChevronDown aria-hidden="true" className="size-4" />
            </button>
          }
        />
      ) : null}

      <span aria-hidden="true" className="my-2 w-px shrink-0 bg-border" />

      {shows.map((option) => (
        <Chip
          key={option.value}
          active={filters.show === option.value}
          className="shrink-0"
          data-testid={`sessions-show-${option.value}`}
          onClick={() => {
            onChange({ show: option.value })
          }}
        >
          <FormattedMessage id={option.label} />
        </Chip>
      ))}

      <Chip
        active={filters.mine}
        className="shrink-0"
        data-testid="sessions-mine"
        onClick={() => {
          onChange({ mine: !filters.mine })
        }}
      >
        <FormattedMessage id="sessions.mine" />
      </Chip>

      {venues.length > 1 ? (
        <ComboboxMenu
          label={intl.formatMessage({ id: 'sessions.venue' })}
          testId="sessions-venue"
          value={filters.venue ?? anyVenue}
          options={[
            { value: anyVenue, label: intl.formatMessage({ id: 'sessions.venue.any' }) },
            ...venues.map((option) => ({ value: option.id, label: option.name })),
          ]}
          onValueChange={(value) => {
            onChange({ venue: venues.find((option) => option.id === value)?.id })
          }}
          trigger={
            <button
              type="button"
              className={cn(chipClass(venue !== undefined), 'shrink-0')}
              data-testid="sessions-venue"
            >
              <MapPin aria-hidden="true" className="size-4" />
              <span className="sr-only">
                {intl.formatMessage({ id: 'sessions.venue' })}
                {colon}
              </span>
              {venue ? venue.name : <FormattedMessage id="sessions.venue.any" />}
              <ChevronDown aria-hidden="true" className="size-4" />
            </button>
          }
        />
      ) : null}
    </>
  )
  const activeCount =
    (filters.show === 'all' ? 0 : 1) +
    (filters.mine ? 1 : 0) +
    (filters.venue === undefined ? 0 : 1)

  return (
    <div className="@container flex items-center gap-2" data-testid="sessions-toolbar">
      <CountBadge
        shown={count}
        total={count}
        sentence={intl.formatMessage({ id: 'sessions.count' }, { count })}
        testId="sessions-count"
      />
      <div
        role="group"
        aria-label={intl.formatMessage({ id: 'sessions.filters' })}
        className="scroll-strip hidden min-w-0 flex-1 gap-1.5 overflow-x-auto @2xl:flex"
      >
        {chips}
        <StripArrows />
      </div>
      <div className="ml-auto flex min-w-0 flex-1 items-center justify-end @2xl:flex-none">
        <ExpandingSearch
          query={filters.query}
          onQueryChange={(query) => {
            onChange({ query })
          }}
          testId="sessions-search"
          label={intl.formatMessage({ id: 'sessions.search' })}
          placeholder={intl.formatMessage({ id: 'sessions.search.placeholder' })}
          className="@2xl:w-64 @2xl:flex-none @5xl:w-80"
        />
        <FiltersButton activeCount={activeCount} testId="sessions-filters" className="@2xl:hidden">
          {chips}
        </FiltersButton>
      </div>
    </div>
  )
}
