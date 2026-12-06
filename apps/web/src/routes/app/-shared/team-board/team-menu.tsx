import { cardsOf, moveTeam, type BoardTeam, type GroupId } from '@repo/domain'
import {
  ArrowDownUp,
  ArrowDownWideNarrow,
  ArrowLeft,
  ArrowRight,
  ArrowUpAZ,
  ArrowUpNarrowWide,
  Copy,
  Ellipsis,
  Image as ImageIcon,
  Palette,
  LayoutPanelTop,
  Shield,
  Swords,
  Columns2,
  Trash2,
  UserMinus,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Sheet } from '@/components/ui/sheet'
import { Menu, MenuGroup, MenuItem, MenuLink, MenuSubmenu } from '@/components/ui/menu'
import { cn } from '@/lib/cn'
import { type Squad } from '../use-squad'
import { type ColumnFilter } from './board-filter'
import { TeamPageLink, type BoardPlace } from './board-place'
import { ColumnFilterMenu } from './column-filter'
import { TeamAvatarField } from './team-avatar-field'
import { ColourChoices } from './team-colour'
import {
  cardSortLabels,
  cardSorts,
  emptied,
  pictured,
  sorted,
  type CardSort,
  type Edit,
} from './team-actions'
import { useTeamName } from '@/lib/team-label'

export const sortIcons: Record<CardSort, LucideIcon> = {
  ratingUp: ArrowUpNarrowWide,
  ratingDown: ArrowDownWideNarrow,
  defenceFirst: Shield,
  attackFirst: Swords,
  name: ArrowUpAZ,
}

/**
 * Everything a team's column can do, behind its "..." as a Trello list's:
 * open it, compare it with another, order its cards, filter them, move it,
 * change its picture, copy, empty or delete it. The board and the pitch share
 * it, so a team does the same things in either view. Lists of choices
 * (comparing, sorting, filtering) sit one level in, so the menu stays short.
 */
export function TeamMenu({
  team,
  teams,
  squad,
  place,
  groupId,
  onEdit,
  onDuplicate,
  sortable,
  filter,
  tone = 'default',
}: {
  team: BoardTeam
  /** In board order. */
  teams: BoardTeam[]
  squad: Squad
  /** Where the team's page lives. Absent: no page to open or compare on. */
  place: BoardPlace | undefined
  /** Whose files a picture joins. Absent: no picture to change here. */
  groupId?: GroupId | undefined
  onEdit: (edit: Edit) => void
  /** Absent where a copy makes no sense, or when the board is full. */
  onDuplicate: ((team: BoardTeam) => void) | undefined
  /** Card order shows only on the board: on the pitch, places decide. */
  sortable: boolean
  /** This person's filter of the column, on the board only. */
  filter?: { value: ColumnFilter; onChange: (filter: ColumnFilter) => void } | undefined
  /** Over the grass, the button takes the pitch's colours. */
  tone?: 'default' | 'onPitch'
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const index = teams.findIndex((row) => row.id === team.id)
  const cards = cardsOf(team)
  const [picturing, setPicturing] = useState(false)
  const [colouring, setColouring] = useState(false)
  const others = teams.filter((row) => row.id !== team.id)

  function shift(to: number): void {
    onEdit({ teams: moveTeam(teams, team.id, to) })
  }

  return (
    <>
      <Menu
        trigger={
          <IconButton
            label={intl.formatMessage({ id: 'board.team.edit' }, { team: teamName(team) })}
            data-testid={`team-menu-${team.id}`}
            className={cn('size-9', tone === 'onPitch' && 'text-on-pitch hover:bg-pitch')}
          >
            <Ellipsis aria-hidden="true" className="size-5" />
          </IconButton>
        }
      >
        <MenuGroup heading={teamName(team)}>
          {place === undefined ? null : (
            <MenuLink
              icon={<LayoutPanelTop />}
              link={<TeamPageLink place={place} teamId={team.id} />}
            >
              <FormattedMessage id="board.team.view" />
            </MenuLink>
          )}
          <MenuItem
            icon={<ArrowLeft />}
            testId="team-left"
            disabled={index <= 0}
            onSelect={() => {
              shift(index - 1)
            }}
          >
            <FormattedMessage id="board.team.left" />
          </MenuItem>
          <MenuItem
            icon={<ArrowRight />}
            testId="team-right"
            disabled={index === teams.length - 1}
            onSelect={() => {
              shift(index + 1)
            }}
          >
            <FormattedMessage id="board.team.right" />
          </MenuItem>
          {place !== undefined && others.length > 0 ? (
            <MenuSubmenu
              icon={<Columns2 />}
              label={<FormattedMessage id="team.compare" />}
              testId="team-menu-compare"
            >
              {others.map((other) => (
                <MenuLink
                  key={other.id}
                  link={
                    <TeamPageLink
                      place={place}
                      teamId={team.id}
                      compareWith={other.id}
                      data-testid={`team-menu-compare-${other.id}`}
                    />
                  }
                >
                  {teamName(other)}
                </MenuLink>
              ))}
            </MenuSubmenu>
          ) : null}
          {sortable && cards.length > 1 ? (
            <MenuSubmenu
              icon={<ArrowDownUp />}
              label={<FormattedMessage id="board.sort" />}
              testId="team-sort"
            >
              {cardSorts.map((sort) => {
                const Icon = sortIcons[sort]
                return (
                  <MenuItem
                    key={sort}
                    icon={<Icon />}
                    testId={`team-sort-${sort}`}
                    onSelect={() => {
                      const edit = sorted(intl, teams, team, squad, sort)
                      if (edit) onEdit(edit)
                    }}
                  >
                    <FormattedMessage id={cardSortLabels[sort]} />
                  </MenuItem>
                )
              })}
            </MenuSubmenu>
          ) : null}
          {filter === undefined ? null : (
            <ColumnFilterMenu
              filter={filter.value}
              onChange={filter.onChange}
              testId={`team-filter-${team.id}`}
            />
          )}
        </MenuGroup>
        <MenuGroup heading={<FormattedMessage id="board.team.more" />}>
          <MenuItem
            icon={<Palette />}
            testId="team-colours-open"
            onSelect={() => {
              setColouring(true)
            }}
          >
            <FormattedMessage id="board.team.colours" />
          </MenuItem>
          {groupId === undefined ? null : (
            <MenuItem
              icon={<ImageIcon />}
              testId="team-picture"
              onSelect={() => {
                setPicturing(true)
              }}
            >
              <FormattedMessage id="team.avatar" />
            </MenuItem>
          )}
          <MenuItem
            icon={<Copy />}
            testId="team-duplicate"
            disabled={onDuplicate === undefined}
            onSelect={() => {
              onDuplicate?.(team)
            }}
          >
            <FormattedMessage id="board.team.duplicate" />
          </MenuItem>
          <MenuItem
            icon={<UserMinus />}
            testId="team-empty"
            disabled={cards.length === 0}
            onSelect={() => {
              const edit = emptied(teams, team)
              if (edit) {
                onEdit({
                  ...edit,
                  removed: { id: 'removed.team.emptied', values: { team: teamName(team) } },
                })
              }
            }}
          >
            <FormattedMessage id="board.team.empty" />
          </MenuItem>
          {/* Deleting a team never touches a match; its toast offers to put it back. */}
          <MenuItem
            icon={<Trash2 />}
            tone="danger"
            testId="team-remove"
            onSelect={() => {
              onEdit({
                teams: teams.filter((row) => row.id !== team.id),
                removed: { id: 'removed.team', values: { team: teamName(team) } },
              })
            }}
          >
            <FormattedMessage id="team.remove" />
          </MenuItem>
        </MenuGroup>
      </Menu>
      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={colouring}
        onOpenChange={setColouring}
        title={intl.formatMessage({ id: 'board.team.colour' }, { team: teamName(team) })}
      >
        <div className="pb-4">
          <ColourChoices team={team} teams={teams} onEdit={onEdit} />
        </div>
      </Sheet>
      {groupId === undefined ? null : (
        <Sheet
          labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
          open={picturing}
          onOpenChange={setPicturing}
          title={intl.formatMessage({ id: 'team.avatar' })}
          description={teamName(team)}
        >
          <div className="pb-4">
            <TeamAvatarField
              team={team}
              groupId={groupId}
              bare
              onChange={(avatar) => {
                const edit = pictured(teams, team, avatar)
                if (edit) onEdit(edit)
              }}
            />
          </div>
        </Sheet>
      )}
    </>
  )
}
