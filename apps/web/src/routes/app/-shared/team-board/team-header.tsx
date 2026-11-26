import { formationText, moveTeam, squadOf, type BoardTeam, type SessionId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight, Ellipsis, LayoutPanelTop, Pin, PinOff, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { KitBadge } from '@/components/ui/kit-badge'
import { Menu, MenuItem, MenuLink } from '@/components/ui/menu'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot, unknownValue, space } from '@/lib/punctuation'
import { type Squad } from '../use-squad'
import { levelOf } from './board-state'
import { renamed, type Edit } from './team-actions'
import { TeamColourEditor } from './team-colour'

const badgeClass =
  'flex h-7 min-w-7 items-center justify-center rounded-full border border-border px-1.5 text-xs font-bold'

/** The bib, how many and their average: overlapping the column's top corner. */
function Badges({
  team,
  teams,
  squad,
  onEdit,
}: {
  team: BoardTeam
  teams: BoardTeam[]
  squad: Squad
  onEdit: ((edit: Edit) => void) | undefined
}) {
  const format = useFormat()
  const level = levelOf(team.lineup, squad)
  return (
    <div data-no-drag className="absolute -top-3.5 right-2 z-10 flex items-center gap-1">
      {onEdit ? (
        <TeamColourEditor team={team} teams={teams} onEdit={onEdit} />
      ) : (
        <KitBadge
          kit={team.kit}
          colours={team.colours}
          name={team.name}
          size="sm"
          className="rounded-full"
        />
      )}
      <span className={cn(badgeClass, 'bg-surface')}>
        <span aria-hidden="true">{squadOf(team.lineup).length}</span>
        <span className="sr-only">
          <FormattedMessage id="board.team.count" values={{ count: squadOf(team.lineup).length }} />
        </span>
      </span>
      <span
        className={cn(
          badgeClass,
          'rounded-md',
          level.average === null
            ? 'border-dashed bg-surface'
            : 'border-transparent bg-linear-to-br from-rating-from to-rating-to text-on-rating',
        )}
      >
        <span className="sr-only">
          <FormattedMessage id="board.average" />
          {space}
        </span>
        <span data-testid={`average-${team.kit}`}>
          {level.average === null ? unknownValue : format.average(level.average)}
        </span>
      </span>
    </div>
  )
}

function Name({
  team,
  teams,
  onEdit,
}: {
  team: BoardTeam
  teams: BoardTeam[]
  onEdit: ((edit: Edit) => void) | undefined
}) {
  const intl = useIntl()
  const [editing, setEditing] = useState(false)
  const nameClass = 'block w-full truncate font-display text-2xl leading-none uppercase'

  if (!onEdit) return <h3 className={nameClass}>{team.name}</h3>
  if (!editing) {
    return (
      <h3 className="min-w-0">
        <button
          type="button"
          data-testid={`team-rename-${team.kit}`}
          className={cn(nameClass, 'min-h-9 cursor-grab text-left')}
          onClick={() => {
            setEditing(true)
          }}
        >
          {team.name}
          <span className="sr-only">
            {space}
            <FormattedMessage id="board.team.rename" />
          </span>
        </button>
      </h3>
    )
  }
  return (
    <input
      /* Opened by pressing the name: the caret belongs in it. */
      ref={(input) => {
        input?.focus()
      }}
      data-no-drag
      type="text"
      aria-label={intl.formatMessage({ id: 'team.name' })}
      defaultValue={team.name}
      maxLength={24}
      data-testid="team-name"
      className="min-h-9 w-full rounded-lg border border-border bg-surface px-2 text-base"
      onBlur={(event) => {
        setEditing(false)
        const edit = renamed(teams, team, event.target.value)
        if (edit) onEdit(edit)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
        if (event.key !== 'Escape') return
        event.currentTarget.value = team.name
        event.currentTarget.blur()
      }}
    />
  )
}

/** A column's head. Dragging it moves the column; its menu does the same by tap. */
export function TeamHeader({
  team,
  teams,
  squad,
  sessionId,
  pinned,
  onPin,
  onEdit,
}: {
  team: BoardTeam
  /** In board order. */
  teams: BoardTeam[]
  squad: Squad
  /** A session's team has a page of its own; a championship's teams live on the board. */
  sessionId: SessionId | undefined
  pinned: boolean
  onPin: () => void
  onEdit: ((edit: Edit) => void) | undefined
}) {
  const intl = useIntl()
  const index = teams.findIndex((row) => row.id === team.id)
  const { lineup } = team
  const { unknown } = levelOf(lineup, squad)
  const free = lineup.slots.filter((id) => id === null).length
  const keeperless =
    squadOf(lineup).length > 0 &&
    !squadOf(lineup).some((id) => squad.byId.get(id)?.position === 'goalkeeper')
  const openLabel = intl.formatMessage({ id: 'board.team.open' }, { team: team.name })
  const pinLabel = intl.formatMessage(
    { id: pinned ? 'board.team.unpin' : 'board.team.pin' },
    { team: team.name },
  )

  function shift(to: number): void {
    onEdit?.({ teams: moveTeam(teams, team.id, to), label: { id: 'change.team.columns' } })
  }

  return (
    <>
      <Badges team={team} teams={teams} squad={squad} onEdit={onEdit} />
      <div className="flex items-center gap-1 px-2 pt-4">
        <div className="min-w-0 flex-1">
          <Name team={team} teams={teams} onEdit={onEdit} />
        </div>
        <span data-no-drag className="flex shrink-0">
          {sessionId === undefined ? null : (
            <Tooltip label={openLabel}>
              <Link
                to="/app/pelada/$sessionId/times/$teamId"
                params={{ sessionId, teamId: team.id }}
                aria-label={openLabel}
                data-testid={`team-open-${team.kit}`}
                className="inline-flex size-9 items-center justify-center rounded-full hover:bg-surface"
              >
                <LayoutPanelTop aria-hidden="true" className="size-4.5" />
              </Link>
            </Tooltip>
          )}
          <IconButton
            label={pinLabel}
            aria-pressed={pinned}
            className={cn('size-9 max-md:hidden', pinned && 'bg-surface')}
            onClick={onPin}
          >
            {pinned ? (
              <PinOff aria-hidden="true" className="size-4.5" />
            ) : (
              <Pin aria-hidden="true" className="size-4.5" />
            )}
          </IconButton>
          {onEdit ? (
            <Menu
              trigger={
                <IconButton
                  label={intl.formatMessage({ id: 'board.team.edit' }, { team: team.name })}
                  data-testid={`team-menu-${team.kit}`}
                  className="size-9"
                >
                  <Ellipsis aria-hidden="true" className="size-5" />
                </IconButton>
              }
            >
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
                disabled={index === 0}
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
            </Menu>
          ) : null}
        </span>
      </div>
      <p className="truncate px-2 pb-2 text-xs text-text-muted">
        {formationText(lineup.formation)}
        {free === 0 ? null : (
          <>
            {dot}
            <FormattedMessage id="board.team.free" values={{ count: free }} />
          </>
        )}
        {unknown === 0 ? null : (
          <>
            {dot}
            <FormattedMessage id="board.team.unknown" values={{ count: unknown }} />
          </>
        )}
        {keeperless ? (
          <>
            {dot}
            <FormattedMessage id="board.team.noKeeper" />
          </>
        ) : null}
      </p>
    </>
  )
}
