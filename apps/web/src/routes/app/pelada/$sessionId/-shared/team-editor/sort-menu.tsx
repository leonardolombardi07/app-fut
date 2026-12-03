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
import { Tooltip } from '@/components/ui/tooltip'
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

/** The menu's trigger: named in words from a tablet up, an icon with a tooltip on a phone. */
function SortButton(props: Omit<ComponentProps<'button'>, 'children'>) {
  const intl = useIntl()
  return (
    <Tooltip label={intl.formatMessage({ id: 'board.sortMenu' })}>
      <button
        type="button"
        data-testid="teams-sort"
        className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold hover:bg-surface md:min-h-10"
        {...props}
      >
        <ArrowDownUp aria-hidden="true" className="size-5" />
        <span className="max-md:sr-only">
          <FormattedMessage id="board.sortMenu" />
        </span>
      </button>
    </Tooltip>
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
