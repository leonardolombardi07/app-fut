import {
  ArrowDownUp,
  ArrowDownWideNarrow,
  ArrowUpAZ,
  ArrowUpNarrowWide,
  type LucideIcon,
} from 'lucide-react'
import { type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Menu, MenuGroup, MenuItem } from '@/components/ui/menu'
import { IconButton } from '@/components/ui/icon-button'
import { sortIcons } from '../../../../-shared/team-board/team-menu'
import {
  cardSortLabels,
  cardSorts,
  teamSortLabels,
  teamSorts,
  type CardSort,
  type TeamSort,
} from '../../../../-shared/team-board/team-actions'

const teamIcons: Record<TeamSort, LucideIcon> = {
  ratingDown: ArrowDownWideNarrow,
  ratingUp: ArrowUpNarrowWide,
  name: ArrowUpAZ,
}

/** The menu's trigger: just the icon, named by its tooltip and accessible name. */
function SortButton(props: Omit<ComponentProps<'button'>, 'children' | 'aria-label'>) {
  const intl = useIntl()
  return (
    <IconButton
      label={intl.formatMessage({ id: 'board.sortMenu' })}
      data-testid="teams-sort"
      className="md:size-10"
      {...props}
    >
      <ArrowDownUp aria-hidden="true" className="size-5" />
    </IconButton>
  )
}

/**
 * Orders the board from its header, in one place for both views: the teams
 * themselves (best first, by the average each one shows), and the cards of
 * every team at once. Each choice is one step of undo.
 */
export function SortMenu({
  onSortTeams,
  onSortCards,
}: {
  onSortTeams: (sort: TeamSort) => void
  /** Absent on the pitch: there places decide, and a bench's order is who comes on next. */
  onSortCards?: ((sort: CardSort) => void) | undefined
}) {
  return (
    <Menu trigger={<SortButton />}>
      <MenuGroup heading={<FormattedMessage id="board.sortMenu.teams" />}>
        {teamSorts.map((sort) => {
          const Icon = teamIcons[sort]
          return (
            <MenuItem
              key={sort}
              icon={<Icon />}
              testId={`teams-sort-teams-${sort}`}
              onSelect={() => {
                onSortTeams(sort)
              }}
            >
              <FormattedMessage id={teamSortLabels[sort]} />
            </MenuItem>
          )
        })}
      </MenuGroup>
      {onSortCards === undefined ? null : (
        <MenuGroup heading={<FormattedMessage id="board.sortMenu.players" />}>
          {cardSorts.map((sort) => {
            const Icon = sortIcons[sort]
            return (
              <MenuItem
                key={sort}
                icon={<Icon />}
                testId={`teams-sort-${sort}`}
                onSelect={() => {
                  onSortCards(sort)
                }}
              >
                <FormattedMessage id={cardSortLabels[sort]} />
              </MenuItem>
            )
          })}
        </MenuGroup>
      )}
    </Menu>
  )
}
