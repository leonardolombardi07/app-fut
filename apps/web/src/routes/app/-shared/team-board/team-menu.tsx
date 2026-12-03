import { cardsOf, moveTeam, type BoardTeam, type SessionId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import {
  ArrowDownWideNarrow,
  ArrowLeft,
  ArrowRight,
  ArrowUpAZ,
  ArrowUpNarrowWide,
  Copy,
  Ellipsis,
  LayoutPanelTop,
  Shield,
  Swords,
  Trash2,
  UserMinus,
  type LucideIcon,
} from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuGroup, MenuItem, MenuLink } from '@/components/ui/menu'
import { cn } from '@/lib/cn'
import { type Squad } from '../use-squad'
import {
  cardSortLabels,
  cardSorts,
  emptied,
  sorted,
  type CardSort,
  type Edit,
} from './team-actions'

export const sortIcons: Record<CardSort, LucideIcon> = {
  ratingUp: ArrowUpNarrowWide,
  ratingDown: ArrowDownWideNarrow,
  defenceFirst: Shield,
  attackFirst: Swords,
  name: ArrowUpAZ,
}

/**
 * Everything a team's column can do, behind its "..." as a Trello list's:
 * open it, order its cards, move it, copy, empty or delete it. The board and
 * the pitch share it, so a team does the same things in either view.
 */
export function TeamMenu({
  team,
  teams,
  squad,
  sessionId,
  onEdit,
  onDuplicate,
  sortable,
  tone = 'default',
}: {
  team: BoardTeam
  /** In board order. */
  teams: BoardTeam[]
  squad: Squad
  sessionId: SessionId | undefined
  onEdit: (edit: Edit) => void
  /** Absent where a copy makes no sense, or when every bib is taken. */
  onDuplicate: ((team: BoardTeam) => void) | undefined
  /** Card order shows only on the board: on the pitch, places decide. */
  sortable: boolean
  /** Over the grass, the button takes the pitch's colours. */
  tone?: 'default' | 'onPitch'
}) {
  const intl = useIntl()
  const index = teams.findIndex((row) => row.id === team.id)
  const cards = cardsOf(team)

  function shift(to: number): void {
    onEdit({ teams: moveTeam(teams, team.id, to), label: { id: 'change.team.columns' } })
  }

  return (
    <Menu
      trigger={
        <IconButton
          label={intl.formatMessage({ id: 'board.team.edit' }, { team: team.name })}
          data-testid={`team-menu-${team.kit}`}
          className={cn('size-9', tone === 'onPitch' && 'text-on-pitch hover:bg-pitch')}
        >
          <Ellipsis aria-hidden="true" className="size-5" />
        </IconButton>
      }
    >
      <MenuGroup heading={team.name}>
        {sessionId === undefined ? null : (
          <MenuLink
            icon={<LayoutPanelTop />}
            link={
              <Link
                to="/app/pelada/$sessionId/times/$teamId"
                params={{ sessionId, teamId: team.id }}
              />
            }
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
      </MenuGroup>
      {sortable && cards.length > 1 ? (
        <MenuGroup heading={<FormattedMessage id="board.sort" />}>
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
        </MenuGroup>
      ) : null}
      <MenuGroup heading={<FormattedMessage id="board.team.more" />}>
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
            if (edit) onEdit(edit)
          }}
        >
          <FormattedMessage id="board.team.empty" />
        </MenuItem>
        {/* Deleting a team never touches a match, and undo brings it back. */}
        <MenuItem
          icon={<Trash2 />}
          tone="danger"
          testId="team-remove"
          onSelect={() => {
            onEdit({
              teams: teams.filter((row) => row.id !== team.id),
              label: { id: 'change.team.remove', values: { team: team.name } },
            })
          }}
        >
          <FormattedMessage id="team.remove" />
        </MenuItem>
      </MenuGroup>
    </Menu>
  )
}
