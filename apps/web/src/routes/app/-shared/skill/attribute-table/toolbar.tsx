import { Position } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Columns3, ListFilter, Maximize2, Minimize2, Search, X } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { space } from '@/lib/punctuation'
import { scoreLabel } from './filter-sheet'
import { noFilters, toggled, type Filters, type Standing } from './filters'

/** Short names, so the chips fit on one line beside the search on a wide screen. */
const standingShort: Record<Standing, MessageKey> = {
  admins: 'attribute.table.who.admins',
  members: 'attribute.table.who.members',
  hired: 'attribute.table.who.hired',
  guests: 'attribute.table.who.guests',
  outside: 'attribute.table.who.outside',
}

/** A small chip: 44px tall on a phone, compact where there is a mouse. */
function SmallChip({
  active,
  testId,
  onClick,
  children,
}: {
  active: boolean
  testId: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      data-testid={testId}
      onClick={onClick}
      className={cn(
        'relative inline-flex min-h-11 shrink-0 items-center rounded-full border px-3 text-xs font-semibold whitespace-nowrap md:min-h-8',
        active
          ? 'border-action bg-action text-on-action'
          : 'border-border text-text hover:bg-surface-muted',
      )}
    >
      {children}
    </button>
  )
}

function Divider() {
  return <span aria-hidden="true" className="my-2 w-px shrink-0 bg-border md:my-1.5" />
}

/** A filter that is on, said in words, that takes itself off when pressed. */
function ActiveFilter({
  children,
  testId,
  onRemove,
}: {
  children: ReactNode
  testId: string
  onRemove: () => void
}) {
  const intl = useIntl()
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onRemove}
      className="relative inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-surface-muted pr-2 pl-3 text-xs font-semibold md:min-h-7"
    >
      {children}
      <span className="sr-only">
        {space}
        {intl.formatMessage({ id: 'attribute.table.filter.remove' })}
      </span>
      <X aria-hidden="true" className="size-3" />
    </button>
  )
}

const iconClass = 'size-11 md:size-9'

/**
 * Search, the common filters and the table's controls, as icons with
 * tooltips, laid out by the room it gets: the search with the icons, the
 * chips in one line that scrolls sideways, then the count with the filters
 * that are on. Only when there is room for all of it do the first two share
 * a line; chips never wrap into a block. `relative` on the chips keeps their
 * hidden text inside the scrolling line, or it would widen the page. Filters that are on show
 * as chips that take themselves off.
 */
export function Toolbar({
  query,
  onQueryChange,
  filters,
  onFiltersChange,
  standings,
  positions,
  activeCount,
  onOpenFilters,
  onOpenColumns,
  fullscreen,
  onFullscreenChange,
  shown,
  total,
}: {
  query: string
  onQueryChange: (query: string) => void
  filters: Filters
  onFiltersChange: (next: Filters) => void
  /** The standings someone in the table has. */
  standings: readonly Standing[]
  /** The positions someone in the table plays, in pitch order: thirteen chips would not fit. */
  positions: readonly Position[]
  activeCount: number
  onOpenFilters: () => void
  onOpenColumns: () => void
  fullscreen: boolean
  onFullscreenChange: (fullscreen: boolean) => void
  shown: number
  total: number
}) {
  const intl = useIntl()
  const searchId = useId()
  const clearLabel = intl.formatMessage({ id: 'attribute.table.search.clear' })
  const filtered = activeCount > 0 || query.trim() !== ''

  return (
    <div className="@container flex flex-col gap-2" data-testid="attribute-toolbar">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2 @7xl:flex-nowrap">
        <div className="relative order-1 min-w-0 flex-1 @2xl:max-w-sm @7xl:w-64 @7xl:flex-none">
          <label htmlFor={searchId} className="sr-only">
            {intl.formatMessage({ id: 'roster.search' })}
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted"
          />
          <input
            id={searchId}
            /* Not type="search": its own clear button is too small to tap. */
            type="text"
            role="searchbox"
            enterKeyHint="search"
            autoComplete="off"
            value={query}
            placeholder={intl.formatMessage({ id: 'roster.searchPlaceholder' })}
            data-testid="attribute-search"
            className="min-h-11 w-full rounded-full border border-border bg-surface pr-10 pl-9 text-base text-text placeholder:text-text-muted md:min-h-9 md:text-sm"
            onChange={(event) => {
              onQueryChange(event.target.value)
            }}
          />
          {query === '' ? null : (
            <Tooltip label={clearLabel}>
              <button
                type="button"
                aria-label={clearLabel}
                data-testid="attribute-search-clear"
                className="absolute top-1/2 right-0.5 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-text-muted hover:bg-surface-muted md:size-8"
                onClick={() => {
                  onQueryChange('')
                }}
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </Tooltip>
          )}
        </div>

        <div className="order-2 ml-auto flex shrink-0 items-center @7xl:order-3">
          <IconButton
            label={intl.formatMessage(
              { id: 'attribute.table.filtersCount' },
              { count: activeCount },
            )}
            data-testid="attribute-filters-open"
            className={cn('relative', iconClass, activeCount > 0 && 'bg-surface-muted')}
            onClick={onOpenFilters}
          >
            <ListFilter aria-hidden="true" className="size-4" />
            {activeCount > 0 ? (
              <span className="absolute top-1 right-1 inline-flex size-4 items-center justify-center rounded-full bg-action text-xs leading-none font-semibold text-on-action tabular-nums md:top-0 md:right-0">
                {activeCount}
              </span>
            ) : null}
          </IconButton>
          <IconButton
            label={intl.formatMessage({ id: 'attribute.table.columns' })}
            data-testid="attribute-columns-open"
            className={iconClass}
            onClick={onOpenColumns}
          >
            <Columns3 aria-hidden="true" className="size-4" />
          </IconButton>
          <IconButton
            label={intl.formatMessage({
              id: fullscreen ? 'attribute.table.fullscreen.exit' : 'attribute.table.fullscreen',
            })}
            aria-pressed={fullscreen}
            data-testid="attribute-fullscreen"
            className={iconClass}
            onClick={() => {
              onFullscreenChange(!fullscreen)
            }}
          >
            {fullscreen ? (
              <Minimize2 aria-hidden="true" className="size-4" />
            ) : (
              <Maximize2 aria-hidden="true" className="size-4" />
            )}
          </IconButton>
        </div>

        <div
          role="group"
          aria-label={intl.formatMessage({ id: 'attribute.table.filters' })}
          className="scroll-thin order-3 -mx-4 flex w-full min-w-0 gap-1 overflow-x-auto px-4 md:mx-0 md:px-0 @7xl:order-2 @7xl:w-auto @7xl:flex-1"
        >
          {standings.length > 1 ? (
            <>
              {standings.map((standing) => (
                <SmallChip
                  key={standing}
                  active={filters.standing.has(standing)}
                  testId={`standing-${standing}`}
                  onClick={() => {
                    onFiltersChange({ ...filters, standing: toggled(filters.standing, standing) })
                  }}
                >
                  <FormattedMessage id={standingShort[standing]} />
                </SmallChip>
              ))}
              <Divider />
            </>
          ) : null}
          {Position.options
            .filter((position) => positions.includes(position) || filters.position.has(position))
            .map((position) => (
              <SmallChip
                key={position}
                active={filters.position.has(position)}
                testId={`position-${position}`}
                onClick={() => {
                  onFiltersChange({ ...filters, position: toggled(filters.position, position) })
                }}
              >
                <FormattedMessage id={`position.short.${position}`} />
                <span className="sr-only">
                  {space}
                  <FormattedMessage id={`position.${position}`} />
                </span>
              </SmallChip>
            ))}
        </div>
      </div>

      {/*
       * The count leads, so it holds the same place whatever is on; the filters
       * that are on follow in one line that scrolls sideways on a phone.
       */}
      <div className="scroll-thin -mx-4 flex min-w-0 items-center gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
        <p
          className="shrink-0 pr-1 text-xs text-text-muted"
          aria-live="polite"
          data-testid="attribute-count"
        >
          <FormattedMessage id="attribute.table.count" values={{ shown, total }} />
        </p>
        {[...filters.billing].map((billing) => (
          <ActiveFilter
            key={billing}
            testId={`active-billing-${billing}`}
            onRemove={() => {
              onFiltersChange({ ...filters, billing: toggled(filters.billing, billing) })
            }}
          >
            <FormattedMessage id={`billing.${billing}`} />
          </ActiveFilter>
        ))}
        {[...filters.scores].map(([id, range]) => (
          <ActiveFilter
            key={id}
            testId={`active-range-${id}`}
            onRemove={() => {
              const scores = new Map(filters.scores)
              scores.delete(id)
              onFiltersChange({ ...filters, scores })
            }}
          >
            <FormattedMessage
              id="attribute.table.range"
              values={{
                column: intl.formatMessage({ id: scoreLabel(id) }),
                min: Math.min(range.min, range.max),
                max: Math.max(range.min, range.max),
              }}
            />
          </ActiveFilter>
        ))}
        {filtered ? (
          <button
            type="button"
            data-testid="attribute-clear"
            className="inline-flex min-h-11 shrink-0 items-center px-1 text-xs font-semibold underline underline-offset-4 md:min-h-7"
            onClick={() => {
              onFiltersChange(noFilters)
              onQueryChange('')
            }}
          >
            <FormattedMessage id="attribute.table.clear" />
          </button>
        ) : null}
      </div>
    </div>
  )
}
