import { Position } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Columns3, ListFilter, Maximize2, Minimize2 } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/cn'
import { space } from '@/lib/punctuation'
import { ActiveFilter, ChipDivider, SmallChip } from '../../data-table/chips'
import { CountBadge } from '../../data-table/count-badge'
import { ExpandingSearch } from '../../data-table/expanding-search'
import { metrics } from '../metrics'
import { useMetricFormat } from '../metric-format'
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

/** Laid out as the roster's table; on a narrow toolbar the chips stay in the filter sheet. */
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
  kind = 'table',
  lead,
  sort,
}: {
  query: string
  onQueryChange: (query: string) => void
  filters: Filters
  onFiltersChange: (next: Filters) => void
  standings: readonly Standing[]
  positions: readonly Position[]
  activeCount: number
  onOpenFilters: () => void
  onOpenColumns: () => void
  fullscreen: boolean
  onFullscreenChange: (fullscreen: boolean) => void
  shown: number
  total: number
  /** The list has no columns to choose or full screen to go to; it has an order to pick instead. */
  kind?: 'table' | 'list'
  /** The switch between the views, at the left. */
  lead?: ReactNode
  /** The list's order, where the table's column and full screen buttons are. */
  sort?: ReactNode
}) {
  const intl = useIntl()
  const formatValue = useMetricFormat()
  const filtered = activeCount > 0 || query.trim() !== ''

  return (
    <div className="@container flex flex-col gap-2" data-testid="stats-toolbar">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2 @7xl:flex-nowrap">
        <div className="order-1 flex shrink-0 items-center gap-2">
          {lead}
          <CountBadge
            shown={shown}
            total={total}
            sentence={intl.formatMessage({ id: 'attribute.table.count' }, { shown, total })}
            testId="stats-count"
          />
        </div>

        <div className="order-2 ml-auto flex min-w-0 flex-1 items-center justify-end @7xl:order-3 @7xl:flex-none">
          <ExpandingSearch
            query={query}
            onQueryChange={onQueryChange}
            testId="stats-search"
            className="mr-1 @2xl:max-w-sm @7xl:w-64 @7xl:flex-none"
          />
          <IconButton
            label={intl.formatMessage(
              { id: 'attribute.table.filtersCount' },
              { count: activeCount },
            )}
            data-testid="stats-filters-open"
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
                data-testid="stats-columns-open"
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
                data-testid="stats-fullscreen"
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
                  testId={`stats-standing-${standing}`}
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
                testId={`stats-position-${position}`}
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
          {[...filters.ranges].map(([id, range]) => (
            <ActiveFilter
              key={id}
              testId={`stats-active-range-${id}`}
              onRemove={() => {
                const ranges = new Map(filters.ranges)
                ranges.delete(id)
                onFiltersChange({ ...filters, ranges })
              }}
            >
              <FormattedMessage
                id="attribute.table.range"
                values={{
                  column: intl.formatMessage({ id: metrics[id].label }),
                  min: formatValue(metrics[id], Math.min(range.min, range.max)),
                  max: formatValue(metrics[id], Math.max(range.min, range.max)),
                }}
              />
            </ActiveFilter>
          ))}
          {filtered ? (
            <button
              type="button"
              data-testid="stats-clear"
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
