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
 * It stays in its place on the pitch so the bar does not jump between views.
 * Not natively disabled, which would silence its tooltip.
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

/** Each choice is one edit. */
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
