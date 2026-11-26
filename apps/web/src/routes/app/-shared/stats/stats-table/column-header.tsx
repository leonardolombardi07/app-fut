import { type HeaderContext } from '@tanstack/react-table'
import {
  ArrowDown,
  ArrowDownWideNarrow,
  ArrowUp,
  ArrowUpNarrowWide,
  ChevronDown,
  ChevronsLeftRight,
  ChevronsRightLeft,
  EyeOff,
  ListFilter,
  ListPlus,
  RotateCcw,
} from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuGroup, MenuItem } from '@/components/ui/menu'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { colon } from '@/lib/punctuation'
import { ResizeHandle, widthStep } from '../../data-table/resize-handle'
import { metrics } from '../metrics'
import { type ColumnInfo, type Features, type TableRow } from './columns'

/** The full name, the header's few letters, and what it means. */
function namesOf(info: ColumnInfo, intl: ReturnType<typeof useIntl>) {
  switch (info.kind) {
    case 'metric': {
      const metric = metrics[info.metric]
      return {
        label: intl.formatMessage({ id: metric.label }),
        short: intl.formatMessage({ id: metric.short }),
        hint: intl.formatMessage({ id: metric.hint }),
      }
    }
    case 'form': {
      const label = intl.formatMessage({ id: 'stats.table.form' })
      return { label, short: label, hint: intl.formatMessage({ id: 'stats.table.form.hint' }) }
    }
    case 'player':
    case 'facet': {
      const label = intl.formatMessage({ id: 'stats.table.player' })
      return { label, short: label, hint: undefined }
    }
  }
}

/**
 * A column's header. Pressing its letters sorts by it, best first, and
 * pressing again flips the order; shift adds it as a tiebreak. Its menu says
 * all of that in words, for touch and for screen readers, and also filters,
 * hides and sizes the column.
 */
export function ColumnHeader<Value>({
  column,
  table,
  header,
}: HeaderContext<Features, TableRow, Value>) {
  const intl = useIntl()
  const format = useFormat()
  const info = column.columnDef.meta?.info
  const meta = table.options.meta
  if (!info || !meta) return null

  const { label, short, hint } = namesOf(info, intl)
  const canSort = column.getCanSort()
  const sorted = column.getIsSorted()
  /* `sortDescFirst` decides which way is "first": best for statistics, A to Z for names. */
  const firstDesc = column.columnDef.sortDescFirst === true
  const labels =
    info.kind === 'player'
      ? ({ first: 'attribute.table.sort.az', second: 'attribute.table.sort.za' } as const)
      : ({ first: 'attribute.table.sort.best', second: 'attribute.table.sort.worst' } as const)
  const metric = info.kind === 'metric' ? info.metric : undefined
  const hideable = info.kind === 'metric' ? info.metric : info.kind === 'form' ? 'form' : undefined

  const name: ReactNode = (
    <>
      <span className="truncate">{short}</span>
      {/* The visible letters stay in the name; the full name follows for screen readers. */}
      {short === label ? null : (
        <span className="sr-only">
          {colon}
          {label}
        </span>
      )}
    </>
  )
  const trigger = canSort ? (
    <button
      type="button"
      data-testid={`stats-sort-${column.id}`}
      onClick={(event) => {
        column.toggleSorting(undefined, event.shiftKey)
      }}
      className={cn(
        'inline-flex min-h-11 min-w-0 items-center gap-0.5 rounded-md px-1 font-semibold whitespace-nowrap hover:bg-surface-muted hover:text-text md:min-h-9',
        sorted !== false && 'text-text underline underline-offset-4',
      )}
    >
      {name}
      {sorted === false ? null : (
        <span className="inline-flex items-center">
          {sorted === 'desc' ? (
            <ArrowDown aria-hidden="true" className="size-3" />
          ) : (
            <ArrowUp aria-hidden="true" className="size-3" />
          )}
          {meta.sortCount > 1 ? (
            <span className="text-xs tabular-nums">{format.score(column.getSortIndex() + 1)}</span>
          ) : null}
        </span>
      )}
    </button>
  ) : (
    <span
      tabIndex={0}
      className="inline-flex min-h-11 min-w-0 items-center px-1 font-semibold whitespace-nowrap md:min-h-9"
    >
      {name}
    </span>
  )

  return (
    <span
      className={cn(
        'flex min-w-0 items-center gap-0.5',
        info.kind !== 'player' && 'justify-center',
      )}
    >
      {hint === undefined ? (
        trigger
      ) : (
        <Tooltip
          card={
            <span className="flex max-w-64 flex-col gap-1">
              <span className="font-semibold">{label}</span>
              <span className="text-text-muted">{hint}</span>
            </span>
          }
        >
          {trigger}
        </Tooltip>
      )}

      <Menu
        align={info.kind === 'player' ? 'start' : 'center'}
        trigger={
          <IconButton
            label={intl.formatMessage({ id: 'attribute.table.column.menu' }, { column: label })}
            data-testid={`stats-column-menu-${column.id}`}
            className="size-7 shrink-0 text-text-muted"
          >
            <ChevronDown aria-hidden="true" className="size-3.5" />
          </IconButton>
        }
      >
        {canSort ? (
          <MenuGroup heading={label}>
            <MenuItem
              icon={<ArrowDownWideNarrow className="size-4" />}
              testId={`stats-sort-first-${column.id}`}
              onSelect={() => {
                column.toggleSorting(firstDesc, false)
              }}
            >
              <FormattedMessage id={labels.first} />
            </MenuItem>
            <MenuItem
              icon={<ArrowUpNarrowWide className="size-4" />}
              testId={`stats-sort-second-${column.id}`}
              onSelect={() => {
                column.toggleSorting(!firstDesc, false)
              }}
            >
              <FormattedMessage id={labels.second} />
            </MenuItem>
            {sorted === false && meta.sortCount > 0 ? (
              <MenuItem
                icon={<ListPlus className="size-4" />}
                testId={`stats-sort-then-${column.id}`}
                onSelect={() => {
                  column.toggleSorting(firstDesc, true)
                }}
              >
                <FormattedMessage id="attribute.table.sort.then" />
              </MenuItem>
            ) : null}
          </MenuGroup>
        ) : null}
        <MenuGroup heading={<FormattedMessage id="attribute.table.column" />}>
          {metric === undefined ? null : (
            <MenuItem
              icon={<ListFilter className="size-4" />}
              testId={`stats-filter-${column.id}`}
              onSelect={() => {
                meta.filter(metric)
              }}
            >
              <FormattedMessage id="attribute.table.column.filter" />
            </MenuItem>
          )}
          {hideable === undefined ? null : (
            <MenuItem
              icon={<EyeOff className="size-4" />}
              testId={`stats-hide-${column.id}`}
              onSelect={() => {
                meta.hide(hideable)
              }}
            >
              <FormattedMessage id="attribute.table.column.hide" />
            </MenuItem>
          )}
          <MenuItem
            icon={<ChevronsLeftRight className="size-4" />}
            onSelect={() => {
              table.setColumnSizing((current) => ({
                ...current,
                [column.id]: column.getSize() + widthStep,
              }))
            }}
          >
            <FormattedMessage id="attribute.table.column.wider" />
          </MenuItem>
          <MenuItem
            icon={<ChevronsRightLeft className="size-4" />}
            onSelect={() => {
              table.setColumnSizing((current) => ({
                ...current,
                [column.id]: column.getSize() - widthStep,
              }))
            }}
          >
            <FormattedMessage id="attribute.table.column.narrower" />
          </MenuItem>
          <MenuItem
            icon={<RotateCcw className="size-4" />}
            onSelect={() => {
              column.resetSize()
            }}
          >
            <FormattedMessage id="attribute.table.column.resetWidth" />
          </MenuItem>
        </MenuGroup>
      </Menu>
      <ResizeHandle
        label={label}
        testId={`stats-resize-${column.id}`}
        size={column.getSize()}
        minSize={column.columnDef.minSize}
        maxSize={column.columnDef.maxSize}
        resizing={column.getIsResizing()}
        onDrag={header.getResizeHandler()}
        onResizeBy={(by) => {
          table.setColumnSizing((current) => ({ ...current, [column.id]: column.getSize() + by }))
        }}
        onReset={() => {
          column.resetSize()
        }}
      />
    </span>
  )
}
