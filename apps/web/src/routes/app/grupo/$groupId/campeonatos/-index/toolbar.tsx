import { type GameFormat, type VenueId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import {
  ArrowDownAZ,
  ArrowDownUp,
  CalendarDays,
  ChevronDown,
  ListChecks,
  MapPin,
  Shirt,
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
  { value: 'progress', label: 'competitions.sort.progress', icon: ListChecks },
  { value: 'teams', label: 'competitions.sort.teams', icon: Users },
  { value: 'name', label: 'competitions.sort.name', icon: ArrowDownAZ },
]

const shows: readonly { value: Show; label: MessageKey }[] = [
  { value: 'all', label: 'competitions.show.all' },
  { value: 'running', label: 'competitions.running' },
  { value: 'upcoming', label: 'competitions.upcoming' },
  { value: 'finished', label: 'competitions.finished' },
]

const anyValue = 'any'

/**
 * Search, filters and order for the list of championships, in one line: the count
 * as a badge on the left, the search and the filters on the right. On a
 * narrow toolbar the search is an icon that opens leftwards into the field
 * and the filters wait behind one icon in a sheet; from 2xl up they sit
 * inline as a row of chips.
 */
export function Toolbar({
  filters,
  onChange,
  venues,
  formats,
  count,
}: {
  filters: Filters
  onChange: (next: Partial<Filters>) => void
  /** Where this group's championships are played. A choice only when there is more than one. */
  venues: readonly { id: VenueId; name: string }[]
  /** The kinds of football they are. A choice only when there is more than one. */
  formats: readonly GameFormat[]
  /** How many championships match, said as it changes. */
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
          testId="competitions-sort"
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
              data-testid="competitions-sort"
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
          data-testid={`competitions-show-${option.value}`}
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
        data-testid="competitions-mine"
        onClick={() => {
          onChange({ mine: !filters.mine })
        }}
      >
        <FormattedMessage id="sessions.mine" />
      </Chip>

      {formats.length > 1 ? (
        <ComboboxMenu
          label={intl.formatMessage({ id: 'competitions.format' })}
          testId="competitions-format"
          value={filters.format ?? anyValue}
          options={[
            { value: anyValue, label: intl.formatMessage({ id: 'competitions.format.any' }) },
            ...formats.map((option) => ({
              value: option,
              label: intl.formatMessage({ id: `format.${option}` }),
            })),
          ]}
          onValueChange={(value) => {
            onChange({ format: formats.find((option) => option === value) })
          }}
          trigger={
            <button
              type="button"
              className={cn(chipClass(filters.format !== undefined), 'shrink-0')}
              data-testid="competitions-format"
            >
              <Shirt aria-hidden="true" className="size-4" />
              <span className="sr-only">
                {intl.formatMessage({ id: 'competitions.format' })}
                {colon}
              </span>
              {filters.format ? (
                <FormattedMessage id={`format.${filters.format}`} />
              ) : (
                <FormattedMessage id="competitions.format.any" />
              )}
              <ChevronDown aria-hidden="true" className="size-4" />
            </button>
          }
        />
      ) : null}

      {venues.length > 1 ? (
        <ComboboxMenu
          label={intl.formatMessage({ id: 'sessions.venue' })}
          testId="competitions-venue"
          value={filters.venue ?? anyValue}
          options={[
            { value: anyValue, label: intl.formatMessage({ id: 'sessions.venue.any' }) },
            ...venues.map((option) => ({ value: option.id, label: option.name })),
          ]}
          onValueChange={(value) => {
            onChange({ venue: venues.find((option) => option.id === value)?.id })
          }}
          trigger={
            <button
              type="button"
              className={cn(chipClass(venue !== undefined), 'shrink-0')}
              data-testid="competitions-venue"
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
    (filters.venue === undefined ? 0 : 1) +
    (filters.format === undefined ? 0 : 1)

  return (
    <div className="@container flex items-center gap-2" data-testid="competitions-toolbar">
      <CountBadge
        shown={count}
        total={count}
        sentence={intl.formatMessage({ id: 'competitions.count' }, { count })}
        testId="competitions-count"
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
          testId="competitions-search"
          label={intl.formatMessage({ id: 'competitions.search' })}
          placeholder={intl.formatMessage({ id: 'sessions.search.placeholder' })}
          className="@2xl:w-64 @2xl:flex-none @5xl:w-80"
        />
        <FiltersButton
          activeCount={activeCount}
          testId="competitions-filters"
          className="@2xl:hidden"
        >
          {chips}
        </FiltersButton>
      </div>
    </div>
  )
}
