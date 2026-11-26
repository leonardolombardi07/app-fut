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
  Minus,
  Plus,
  RotateCcw,
} from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuGroup, MenuItem } from '@/components/ui/menu'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { labelOf, type ColumnInfo, type Features, type TableRow } from './columns'
import { type HideableColumnId } from './filters'

/** What each way of sorting is called: scores go best or worst first, names A to Z. */
function sortLabels(info: ColumnInfo) {
  switch (info.kind) {
    case 'player':
    case 'facet':
      return { first: 'attribute.table.sort.az', second: 'attribute.table.sort.za' } as const
    case 'position':
      return {
        first: 'attribute.table.sort.keepersFirst',
        second: 'attribute.table.sort.forwardsFirst',
      } as const
    case 'overall':
    case 'general':
    case 'group':
    case 'detail':
      return { first: 'attribute.table.sort.best', second: 'attribute.table.sort.worst' } as const
  }
}

/** The column's id where it can be filtered and hidden: not the name, which always stays. */
function filterableId(info: ColumnInfo): HideableColumnId | undefined {
  switch (info.kind) {
    case 'position':
    case 'overall':
    case 'general':
      return info.kind
    case 'group':
      return info.group
    case 'detail':
      return info.name
    case 'player':
    case 'facet':
      return undefined
  }
}

/**
 * A column's header. Pressing its name sorts by it, best first, and pressing
 * it again flips to worst first; shift adds it as a tiebreak. Its menu says
 * all of that in words, for touch and for screen readers, and also filters,
 * hides, and opens a group into its details.
 */
/** How far one key press or menu choice widens or narrows a column. */
const widthStep = 24

/**
 * The edge of a column, to drag wider or narrower. Dragging is a shortcut: the
 * arrow keys do the same once it has focus, Home puts the width back, and the
 * column menu offers both for touch.
 */
function ResizeHandle<Value>({
  header,
  table,
  label,
}: Pick<HeaderContext<Features, TableRow, Value>, 'header' | 'table'> & { label: string }) {
  const intl = useIntl()
  const { column } = header
  const handler = header.getResizeHandler()
  const size = column.getSize()
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={intl.formatMessage({ id: 'attribute.table.column.width' }, { column: label })}
      aria-valuenow={size}
      aria-valuemin={column.columnDef.minSize}
      aria-valuemax={column.columnDef.maxSize}
      tabIndex={0}
      data-testid={`resize-${column.id}`}
      onMouseDown={handler}
      onTouchStart={handler}
      onDoubleClick={() => {
        column.resetSize()
      }}
      onKeyDown={(event) => {
        const by =
          event.key === 'ArrowRight' ? widthStep : event.key === 'ArrowLeft' ? -widthStep : 0
        if (event.key === 'Home') {
          event.preventDefault()
          column.resetSize()
          return
        }
        if (by === 0) return
        event.preventDefault()
        table.setColumnSizing((current) => ({ ...current, [column.id]: size + by }))
      }}
      className={cn(
        'group/resize absolute inset-y-0 -right-2 z-1 flex w-4 cursor-col-resize touch-none justify-center select-none focus-visible:outline-none',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'my-2 w-0.5 rounded-full transition-colors group-hover/resize:bg-text-muted group-focus-visible/resize:bg-action',
          column.getIsResizing() ? 'bg-action' : 'bg-border',
        )}
      />
    </div>
  )
}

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

  const label = intl.formatMessage({ id: labelOf(info) })
  const sorted = column.getIsSorted()
  /* `sortDescFirst` decides which way is "first": best for scores, A to Z for names. */
  const firstDesc = column.columnDef.sortDescFirst === true
  const labels = sortLabels(info)
  const filterId = filterableId(info)
  const group = info.kind === 'group' ? info.group : undefined
  const open = group !== undefined && meta.isOpen(group)
  const groupName = group === undefined ? '' : label

  return (
    <span
      className={cn(
        'flex min-w-0 items-center gap-0.5',
        info.kind !== 'player' && 'justify-center',
      )}
    >
      <button
        type="button"
        data-testid={`sort-${column.id}`}
        onClick={(event) => {
          column.toggleSorting(undefined, event.shiftKey)
        }}
        className={cn(
          'inline-flex min-h-11 min-w-0 items-center gap-0.5 rounded-md px-1 hover:bg-surface-muted md:min-h-9',
          meta.wrap ? 'text-balance' : 'whitespace-nowrap',
          sorted !== false && 'underline underline-offset-4',
        )}
      >
        <span className={meta.wrap ? undefined : 'truncate'}>{label}</span>
        {sorted === false ? null : (
          <span className="inline-flex items-center" data-testid={`sorted-${column.id}`}>
            {sorted === 'desc' ? (
              <ArrowDown aria-hidden="true" className="size-3" />
            ) : (
              <ArrowUp aria-hidden="true" className="size-3" />
            )}
            {meta.sortCount > 1 ? (
              <span className="text-xs tabular-nums">
                {format.score(column.getSortIndex() + 1)}
              </span>
            ) : null}
          </span>
        )}
      </button>

      <Menu
        align={info.kind === 'player' ? 'start' : 'center'}
        trigger={
          <IconButton
            label={intl.formatMessage({ id: 'attribute.table.column.menu' }, { column: label })}
            data-testid={`column-menu-${column.id}`}
            className="size-7 text-text-muted"
          >
            <ChevronDown aria-hidden="true" className="size-3.5" />
          </IconButton>
        }
      >
        <MenuGroup heading={label}>
          <MenuItem
            icon={<ArrowDownWideNarrow className="size-4" />}
            testId={`sort-first-${column.id}`}
            onSelect={() => {
              column.toggleSorting(firstDesc, false)
            }}
          >
            <FormattedMessage id={labels.first} />
          </MenuItem>
          <MenuItem
            icon={<ArrowUpNarrowWide className="size-4" />}
            testId={`sort-second-${column.id}`}
            onSelect={() => {
              column.toggleSorting(!firstDesc, false)
            }}
          >
            <FormattedMessage id={labels.second} />
          </MenuItem>
          {sorted === false && meta.sortCount > 0 ? (
            <MenuItem
              icon={<ListPlus className="size-4" />}
              testId={`sort-then-${column.id}`}
              onSelect={() => {
                column.toggleSorting(firstDesc, true)
              }}
            >
              <FormattedMessage id="attribute.table.sort.then" />
            </MenuItem>
          ) : null}
        </MenuGroup>
        {
          <MenuGroup heading={<FormattedMessage id="attribute.table.column" />}>
            {filterId === undefined ? null : (
              <MenuItem
                icon={<ListFilter className="size-4" />}
                testId={`filter-${column.id}`}
                onSelect={() => {
                  meta.filter(filterId)
                }}
              >
                <FormattedMessage id="attribute.table.column.filter" />
              </MenuItem>
            )}
            {group === undefined ? null : (
              <MenuItem
                icon={open ? <Minus className="size-4" /> : <Plus className="size-4" />}
                onSelect={() => {
                  meta.toggleDetails(group)
                }}
              >
                <FormattedMessage
                  id={open ? 'attribute.details.hide' : 'attribute.details.show'}
                  values={{ group: groupName }}
                />
              </MenuItem>
            )}
            {filterId === undefined ? null : (
              <MenuItem
                icon={<EyeOff className="size-4" />}
                testId={`hide-${column.id}`}
                onSelect={() => {
                  meta.hide(filterId)
                }}
              >
                <FormattedMessage id="attribute.table.column.hide" />
              </MenuItem>
            )}
            <MenuItem
              icon={<ChevronsLeftRight className="size-4" />}
              testId={`wider-${column.id}`}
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
              testId={`narrower-${column.id}`}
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
        }
      </Menu>

      {group === undefined ? null : (
        <IconButton
          label={intl.formatMessage(
            { id: open ? 'attribute.details.hide' : 'attribute.details.show' },
            { group: groupName },
          )}
          aria-expanded={open}
          data-testid={`expand-${group}`}
          className="size-7"
          onClick={() => {
            meta.toggleDetails(group)
          }}
        >
          {open ? (
            <Minus aria-hidden="true" className="size-3.5" />
          ) : (
            <Plus aria-hidden="true" className="size-3.5" />
          )}
        </IconButton>
      )}
      <ResizeHandle header={header} table={table} label={label} />
    </span>
  )
}
