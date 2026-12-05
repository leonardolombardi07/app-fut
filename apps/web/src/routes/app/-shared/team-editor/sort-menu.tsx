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
import { sortIcons } from '../team-board/team-menu'
import {
  cardSortLabels,
  cardSorts,
  teamSortLabels,
  teamSorts,
  type CardSort,
  type TeamSort,
} from '../team-board/team-actions'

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
 * The same button where there is nothing to order (the pitch): it stays in
 * its place so the bar does not jump between views, and says why on hover
 * and focus. Not natively disabled, which would silence both.
 */
function SortUnavailable() {
  const intl = useIntl()
  return (
    <IconButton
      label={intl.formatMessage({ id: 'board.sortMenu.pitch' })}
      aria-disabled="true"
      data-testid="teams-sort"
      className="cursor-default opacity-50 hover:bg-transparent active:scale-100 md:size-10"
    >
      <ArrowDownUp aria-hidden="true" className="size-5" />
    </IconButton>
  )
}

/**
 * Orders the board from its header: the teams themselves (best first, by the
 * average each one shows), and the cards of every team at once. Each choice
 * is one step of undo. It orders what the board (Quadro) lists; on the pitch
 * (Campo) places decide, so there it is shown switched off.
 */
export function SortMenu({
  available,
  onSortTeams,
  onSortCards,
}: {
  /** Off on the pitch, where nothing is listed in an order. */
  available: boolean
  onSortTeams: (sort: TeamSort) => void
  onSortCards: (sort: CardSort) => void
}) {
  if (!available) return <SortUnavailable />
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
    </Menu>
  )
}
