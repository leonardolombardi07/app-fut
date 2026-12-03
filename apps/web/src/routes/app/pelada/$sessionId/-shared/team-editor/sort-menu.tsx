import { ArrowDownUp } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuGroup, MenuItem } from '@/components/ui/menu'
import { sortIcons } from '../../../../-shared/team-board/team-menu'
import {
  cardSortLabels,
  cardSorts,
  type CardSort,
} from '../../../../-shared/team-board/team-actions'

/**
 * Orders every team's cards at once, from the board's header: the same sorts
 * as each column's menu, applied to all columns as one step of undo.
 */
export function SortMenu({ onSort }: { onSort: (sort: CardSort) => void }) {
  const intl = useIntl()
  return (
    <Menu
      trigger={
        <IconButton
          label={intl.formatMessage({ id: 'board.sortAll' })}
          data-testid="teams-sort"
          className="md:size-10"
        >
          <ArrowDownUp aria-hidden="true" className="size-5" />
        </IconButton>
      }
    >
      <MenuGroup heading={<FormattedMessage id="board.sortAll" />}>
        {cardSorts.map((sort) => {
          const Icon = sortIcons[sort]
          return (
            <MenuItem
              key={sort}
              icon={<Icon />}
              testId={`teams-sort-${sort}`}
              onSelect={() => {
                onSort(sort)
              }}
            >
              <FormattedMessage id={cardSortLabels[sort]} />
            </MenuItem>
          )
        })}
      </MenuGroup>
    </Menu>
  )
}
