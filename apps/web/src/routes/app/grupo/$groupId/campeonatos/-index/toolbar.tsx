import { type GameFormat, type VenueId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import {
  ArrowDownAZ,
  ArrowDownUp,
  CalendarDays,
  ChevronDown,
  ListChecks,
  MapPin,
  Search,
  Shirt,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useId } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Chip, chipClass } from '@/components/ui/chip'
import { ComboboxMenu } from '@/components/ui/combobox'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { colon } from '@/lib/punctuation'
import { type Filters, type Show, type Sort } from './filters'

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
 * Search, filters and order for the list of championships. On a phone the
 * search takes the width and the filters are a row of chips that scrolls
 * sideways; from tablet width up everything sits in one toolbar.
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
  const searchId = useId()
  const sort = sorts.find((option) => option.value === filters.sort) ?? sorts[0]
  const venue = venues.find((option) => option.id === filters.venue)
  const clearLabel = intl.formatMessage({ id: 'sessions.search.clear' })

  return (
    <div
      className="grid grid-cols-1 gap-3 md:flex md:flex-wrap md:items-center"
      data-testid="competitions-toolbar"
    >
      <div className="relative md:w-72 lg:w-80">
        <label htmlFor={searchId} className="sr-only">
          {intl.formatMessage({ id: 'competitions.search' })}
        </label>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-text-muted"
        />
        <input
          id={searchId}
          /* Not type="search": its own clear button is too small to tap. */
          type="text"
          role="searchbox"
          enterKeyHint="search"
          autoComplete="off"
          value={filters.query}
          placeholder={intl.formatMessage({ id: 'competitions.search.placeholder' })}
          data-testid="competitions-search"
          className="min-h-12 w-full rounded-full border border-border bg-surface pr-12 pl-10 text-base text-text placeholder:text-text-muted md:min-h-10 md:text-sm"
          onChange={(event) => {
            onChange({ query: event.target.value })
          }}
        />
        {filters.query === '' ? null : (
          <Tooltip label={clearLabel}>
            <button
              type="button"
              aria-label={clearLabel}
              data-testid="competitions-search-clear"
              className="absolute top-1/2 right-1 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-text-muted hover:bg-surface-muted md:size-8"
              onClick={() => {
                onChange({ query: '' })
              }}
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </Tooltip>
        )}
      </div>

      <div
        role="group"
        aria-label={intl.formatMessage({ id: 'sessions.filters' })}
        className="scroll-strip -mx-4 flex min-w-0 gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:p-0"
      >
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
      </div>

      <p
        className="text-sm text-text-muted md:ml-auto"
        aria-live="polite"
        data-testid="competitions-count"
      >
        <FormattedMessage id="competitions.count" values={{ count }} />
      </p>
    </div>
  )
}
