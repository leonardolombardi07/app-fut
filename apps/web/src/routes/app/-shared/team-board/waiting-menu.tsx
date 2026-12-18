import { ArrowDownUp, Ellipsis, ListOrdered } from 'lucide-react'
import { type MessageKey } from '@repo/i18n'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuRadioGroup, MenuRadioItem, MenuSubmenu } from '@/components/ui/menu'
import { type ColumnFilter } from './board-filter'
import { ColumnFilterMenu } from './column-filter'
import { ColumnMoveItems, type ColumnMoves } from './column-moves'
import { cardSortLabels, cardSorts, type CardSort } from './team-actions'
import { sortIcons } from './team-menu'

/** The people waiting have no order of their own to store: by default the order they confirmed in. */
export type WaitingOrder = 'confirmed' | CardSort

/** Only ways to look, so anyone who sees the board has it. */
export function WaitingMenu({
  order,
  onOrderChange,
  filter,
  onFilterChange,
  ownLabel = 'board.waiting.order.confirmed',
  sorts,
  moves,
}: {
  order: WaitingOrder
  onOrderChange: (order: WaitingOrder) => void
  filter: ColumnFilter
  onFilterChange: (filter: ColumnFilter) => void
  ownLabel?: MessageKey | undefined
  /** Someone waits: there is something to sort and filter. */
  sorts: boolean
  moves: ColumnMoves
}) {
  const intl = useIntl()
  return (
    <Menu
      trigger={
        <IconButton
          label={intl.formatMessage({ id: 'board.waiting.menu' })}
          data-testid="waiting-menu"
          className="size-9 shrink-0"
        >
          <Ellipsis aria-hidden="true" className="size-5" />
        </IconButton>
      }
    >
      {sorts ? (
        <>
          <MenuSubmenu
            icon={<ArrowDownUp />}
            label={<FormattedMessage id="board.sortMenu" />}
            testId="waiting-sort"
          >
            <MenuRadioGroup value={order} onValueChange={onOrderChange}>
              <MenuRadioItem
                value="confirmed"
                icon={<ListOrdered />}
                testId="waiting-sort-confirmed"
              >
                <FormattedMessage id={ownLabel} />
              </MenuRadioItem>
              {cardSorts.map((sort) => {
                const Icon = sortIcons[sort]
                return (
                  <MenuRadioItem
                    key={sort}
                    value={sort}
                    icon={<Icon />}
                    testId={`waiting-sort-${sort}`}
                  >
                    <FormattedMessage id={cardSortLabels[sort]} />
                  </MenuRadioItem>
                )
              })}
            </MenuRadioGroup>
          </MenuSubmenu>
          <ColumnFilterMenu filter={filter} onChange={onFilterChange} testId="waiting-filter" />
        </>
      ) : null}
      <ColumnMoveItems moves={moves} testId="waiting" />
    </Menu>
  )
}
