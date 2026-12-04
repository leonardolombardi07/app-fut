import { ListFilter, X } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { MenuCheckboxItem, MenuGroup, MenuItem, MenuSubmenu } from '@/components/ui/menu'
import {
  columnCount,
  lines,
  noColumnFilter,
  positions,
  scoreBandLabels,
  scoreBands,
  toggled,
  type ColumnFilter,
} from './board-filter'

/**
 * One column's filter as a nested menu, so the column's menu stays one short
 * list: the lines and score bands on its first level, the thirteen positions
 * one level further in. Choices stay open to pick several.
 */
export function ColumnFilterMenu({
  filter,
  onChange,
  testId,
}: {
  filter: ColumnFilter
  onChange: (filter: ColumnFilter) => void
  testId: string
}) {
  const count = columnCount(filter)
  return (
    <MenuSubmenu
      icon={<ListFilter />}
      label={<FormattedMessage id="board.column.filter" />}
      detail={count === 0 ? undefined : count}
      testId={testId}
    >
      <ColumnFilterItems filter={filter} onChange={onChange} testId={testId} />
    </MenuSubmenu>
  )
}

/** The choices themselves, for a menu that is only a filter. */
export function ColumnFilterItems({
  filter,
  onChange,
  testId,
}: {
  filter: ColumnFilter
  onChange: (filter: ColumnFilter) => void
  testId: string
}) {
  return (
    <>
      <MenuGroup heading={<FormattedMessage id="board.filter.line" />}>
        {lines.map((line) => (
          <MenuCheckboxItem
            key={line}
            checked={filter.lines.includes(line)}
            testId={`${testId}-line-${line}`}
            onCheckedChange={() => {
              onChange({ ...filter, lines: toggled(filter.lines, line) })
            }}
          >
            <FormattedMessage id={`line.${line}`} />
          </MenuCheckboxItem>
        ))}
        <MenuSubmenu
          label={<FormattedMessage id="board.column.filter.position" />}
          detail={filter.positions.length === 0 ? undefined : filter.positions.length}
          testId={`${testId}-positions`}
        >
          {positions.map((position) => (
            <MenuCheckboxItem
              key={position}
              checked={filter.positions.includes(position)}
              testId={`${testId}-position-${position}`}
              onCheckedChange={() => {
                onChange({ ...filter, positions: toggled(filter.positions, position) })
              }}
            >
              <FormattedMessage id={`position.${position}`} />
            </MenuCheckboxItem>
          ))}
        </MenuSubmenu>
      </MenuGroup>
      <MenuGroup heading={<FormattedMessage id="board.filter.score" />}>
        {scoreBands.map((band) => (
          <MenuCheckboxItem
            key={band}
            checked={filter.scores.includes(band)}
            testId={`${testId}-score-${band}`}
            onCheckedChange={() => {
              onChange({ ...filter, scores: toggled(filter.scores, band) })
            }}
          >
            <FormattedMessage id={scoreBandLabels[band]} />
          </MenuCheckboxItem>
        ))}
      </MenuGroup>
      {columnCount(filter) === 0 ? null : (
        <MenuGroup heading={<FormattedMessage id="board.column.filter" />}>
          <MenuItem
            icon={<X />}
            testId={`${testId}-clear`}
            onSelect={() => {
              onChange(noColumnFilter)
            }}
          >
            <FormattedMessage id="board.column.filter.clear" />
          </MenuItem>
        </MenuGroup>
      )}
    </>
  )
}

/**
 * Under a filtered column's head: what it is narrowed to, in words, and a way
 * back. Without it a short column would read as a short team.
 */
export function ColumnFilterCue({
  filter,
  onClear,
}: {
  filter: ColumnFilter
  onClear: () => void
}) {
  const intl = useIntl()
  if (columnCount(filter) === 0) return null
  const choices = intl.formatList(
    [
      ...filter.lines.map((line) => intl.formatMessage({ id: `line.${line}` })),
      ...filter.positions.map((position) => intl.formatMessage({ id: `position.${position}` })),
      ...filter.scores.map((band) => intl.formatMessage({ id: scoreBandLabels[band] })),
    ],
    { type: 'unit', style: 'short' },
  )
  return (
    <div
      className="mx-2 mb-2 flex min-h-9 items-center gap-1.5 rounded-lg bg-surface pl-2.5 text-xs"
      data-testid="column-filter-cue"
    >
      <ListFilter aria-hidden="true" className="size-3.5 shrink-0 text-text-muted" />
      <p className="min-w-0 flex-1 truncate" title={choices}>
        <FormattedMessage id="board.column.filtered" values={{ choices }} />
      </p>
      <IconButton
        label={intl.formatMessage({ id: 'board.column.filter.clear' })}
        className="size-9 shrink-0"
        onClick={onClear}
      >
        <X aria-hidden="true" className="size-4" />
      </IconButton>
    </div>
  )
}
