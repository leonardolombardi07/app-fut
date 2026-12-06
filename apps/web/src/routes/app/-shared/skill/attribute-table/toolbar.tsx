import { Position } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Columns3, ListFilter, Maximize2, Minimize2 } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/cn'
import { space } from '@/lib/punctuation'
import { ActiveFilter, ChipDivider, SmallChip } from '../../data-table/chips'
import { ExpandingSearch } from '../../data-table/expanding-search'
import { scoreLabel } from './filter-sheet'
import { noFilters, toggled, type Filters, type Standing } from './filters'
import { StripArrows } from '@/components/ui/strip-arrows'

/** Short names, so the chips fit on one line beside the search on a wide screen. */
const standingShort: Record<Standing, MessageKey> = {
  admins: 'attribute.table.who.admins',
  members: 'attribute.table.who.members',
  hired: 'attribute.table.who.hired',
  guests: 'attribute.table.who.guests',
  outside: 'attribute.table.who.outside',
}

const iconClass = 'size-11 md:size-9'

/**
 * The common filters and the table's controls, as icons with tooltips, laid
 * out by the room it gets. The count is in the pages under the table. The
 * search and the icons sit together on the right, and on a narrow
 * toolbar the search is an icon that opens leftwards into the field. There
 * the chips stay in the filter sheet (which has all of them), so the table
 * starts right under one line. Only when there is room for all of it do the
 * chips share that line; they never wrap into a block. `relative` on the
 * chips keeps their hidden text inside the scrolling line, or it would widen
 * the page. Filters that are on show under it as chips that take themselves
 * off.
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
  kind = 'table',
  lead,
  sort,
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
  /** The list has no columns to choose or full screen to go to; it has an order to pick instead. */
  kind?: 'table' | 'list'
  /** First on the line, such as the switch between the list and the table. */
  lead?: ReactNode
  /** The list's order, where the table's column and full screen buttons are. */
  sort?: ReactNode
}) {
  const intl = useIntl()
  const filtered = activeCount > 0 || query.trim() !== ''

  return (
    <div className="@container flex flex-col gap-2" data-testid="attribute-toolbar">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2 @7xl:flex-nowrap">
        {lead === undefined ? null : <div className="order-1 shrink-0">{lead}</div>}
        <div className="order-2 ml-auto flex min-w-0 flex-1 items-center justify-end @7xl:order-3 @7xl:flex-none">
          <ExpandingSearch
            query={query}
            onQueryChange={onQueryChange}
            testId="attribute-search"
            className="mr-1 @2xl:max-w-sm @7xl:w-64 @7xl:flex-none"
          />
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
          {kind === 'list' ? (
            sort
          ) : (
            <>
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
            </>
          )}
        </div>

        <div
          role="group"
          aria-label={intl.formatMessage({ id: 'attribute.table.filters' })}
          className="scroll-strip order-3 hidden w-full min-w-0 gap-1 overflow-x-auto @2xl:flex @7xl:order-2 @7xl:w-auto @7xl:flex-1"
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
              <ChipDivider />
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
          <StripArrows />
        </div>
      </div>

      {/* The filters that are on, in one line that scrolls sideways on a phone; none, no line. */}
      {activeCount === 0 ? null : (
        <div className="scroll-strip -mx-4 flex min-w-0 items-center gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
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
      )}
    </div>
  )
}
