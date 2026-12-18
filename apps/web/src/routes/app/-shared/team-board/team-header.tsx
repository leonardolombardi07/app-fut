import { formationText, squadOf, type BoardTeam, type GroupId, type PlayerId } from '@repo/domain'
import { ChevronsLeft, LayoutPanelTop, ListFilter, Pin, PinOff } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem } from '@/components/ui/menu'
import { Popover } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { TeamPaint } from '@/components/ui/team-paint'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot, unknownValue, space } from '@/lib/punctuation'
import { type Squad } from '../use-squad'
import { columnCount, type ColumnFilter } from './board-filter'
import { TeamPageLink, type BoardPlace } from './board-place'
import { levelOf, levelOfPeople, strengthOf } from './board-state'
import { ColumnFilterItems } from './column-filter'
import { renamed, type Edit } from './team-actions'
import { TeamPictureSheet } from './team-avatar-field'
import { TeamColourEditor } from './team-colour'
import { TeamMenu } from './team-menu'
import { useTeamName } from '@/lib/team-label'
import { TeamMark } from '@/lib/team-mark'

const badgeClass =
  'flex h-7 min-w-7 items-center justify-center rounded-full border border-border px-1.5 text-xs font-bold'

/** Whether the bench counts in a team's numbers: one choice for the whole board. */
export type BenchCount = { counts: boolean; onChange: (counts: boolean) => void }

/**
 * What a team's average is made of, for everyone or the starters alone. The
 * badge itself keeps everyone, as the board's sort by average does.
 */
function AverageCard({
  team,
  squad,
  bench,
}: {
  team: BoardTeam
  squad: Squad
  /** Absent when no team has a bench: there is nothing to choose. */
  bench: BenchCount | undefined
}) {
  const intl = useIntl()
  const format = useFormat()
  const { lineup } = team
  const counted =
    bench === undefined || bench.counts
      ? squadOf(lineup)
      : lineup.slots.filter((id): id is PlayerId => id !== null)
  const level = levelOfPeople(counted, squad)
  const groups = strengthOf(counted, squad)
  return (
    <div className="flex flex-col gap-3" data-testid={`average-card-${team.id}`}>
      <p className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-text-muted">
          <FormattedMessage id="board.team.count" values={{ count: counted.length }} />
        </span>
        <span className="font-display text-2xl leading-none tabular-nums">
          {level.average === null ? unknownValue : format.average(level.average)}
        </span>
      </p>
      <dl className="grid grid-cols-3 gap-x-4 gap-y-1">
        {groups.map(({ group, value }) => (
          <div key={group} className="flex items-baseline justify-between gap-2">
            <dt className="text-xs font-semibold text-text-muted uppercase">
              <abbr
                title={intl.formatMessage({ id: `attribute.group.${group}` })}
                className="no-underline"
              >
                <FormattedMessage id={`attribute.short.${group}`} />
              </abbr>
            </dt>
            <dd className="font-semibold tabular-nums">{format.score(value)}</dd>
          </div>
        ))}
      </dl>
      {bench === undefined ? null : (
        <div className="border-t border-border pt-2">
          <Switch
            label={intl.formatMessage({ id: 'board.average.bench' })}
            help={intl.formatMessage({ id: 'board.average.bench.hint' })}
            checked={bench.counts}
            onCheckedChange={bench.onChange}
          />
        </div>
      )}
    </div>
  )
}

function Badges({
  team,
  teams,
  squad,
  onEdit,
  bench,
}: {
  team: BoardTeam
  teams: BoardTeam[]
  squad: Squad
  onEdit: ((edit: Edit) => void) | undefined
  bench: BenchCount | undefined
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const format = useFormat()
  const level = levelOf(team.lineup, squad)
  return (
    <div data-no-drag className="absolute -top-3.5 right-2 z-10 flex items-center gap-1">
      {onEdit ? (
        <TeamColourEditor team={team} teams={teams} onEdit={onEdit} cue />
      ) : (
        /* The shirt alone: the picture, or the badge, is already beside the name. */
        <TeamPaint colours={team.colours}>
          <span
            aria-hidden="true"
            className="size-7 rounded-full border border-border bg-surface painted:bg-team"
          />
        </TeamPaint>
      )}
      <span className={cn(badgeClass, 'bg-surface')}>
        <span aria-hidden="true">{squadOf(team.lineup).length}</span>
        <span className="sr-only">
          <FormattedMessage id="board.team.count" values={{ count: squadOf(team.lineup).length }} />
        </span>
      </span>
      <Popover
        openOnHover
        className="w-72"
        title={intl.formatMessage({ id: 'board.average.of' }, { team: teamName(team) })}
        trigger={
          <button
            type="button"
            data-testid={`average-open-${team.id}`}
            className={cn(
              badgeClass,
              'cursor-pointer rounded-md',
              level.average === null
                ? 'border-dashed bg-surface'
                : 'border-transparent bg-linear-to-br from-rating-from to-rating-to text-on-rating',
            )}
          >
            <span className="sr-only">
              <FormattedMessage id="board.average" />
              {space}
            </span>
            <span data-testid={`average-${team.id}`}>
              {level.average === null ? unknownValue : format.average(level.average)}
            </span>
          </button>
        }
      >
        <AverageCard team={team} squad={squad} bench={bench} />
      </Popover>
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
  const teamName = useTeamName()
  const [editing, setEditing] = useState(false)
  const nameClass = 'block w-full truncate font-display text-2xl leading-none uppercase'

  if (!onEdit) return <h3 className={nameClass}>{teamName(team)}</h3>
  if (!editing) {
    return (
      <h3 className="min-w-0">
        <button
          type="button"
          data-testid={`team-rename-${team.id}`}
          className={cn(nameClass, 'min-h-9 cursor-grab text-left')}
          onClick={() => {
            setEditing(true)
          }}
        >
          {teamName(team)}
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
      defaultValue={team.name ?? ''}
      placeholder={teamName({ id: team.id })}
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
        event.currentTarget.value = team.name ?? ''
        event.currentTarget.blur()
      }}
    />
  )
}

function Avatar({
  team,
  teams,
  groupId,
  onEdit,
}: {
  team: BoardTeam
  teams: BoardTeam[]
  groupId: GroupId | undefined
  onEdit: ((edit: Edit) => void) | undefined
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const [open, setOpen] = useState(false)
  const editable = onEdit !== undefined && groupId !== undefined
  // Editable, the badge is the "change picture" button; else it zooms (data-no-drag above).
  const badge = (
    <TeamMark team={team} name={teamName(team)} zoomable={!editable} className="rounded-full" />
  )
  if (!editable) return badge
  const label = intl.formatMessage({ id: 'board.team.picture' }, { team: teamName(team) })
  return (
    <>
      <Tooltip label={label}>
        <button
          type="button"
          data-no-drag
          data-testid={`team-avatar-open-${team.id}`}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
          onClick={() => {
            setOpen(true)
          }}
        >
          {badge}
          <span className="sr-only">{label}</span>
        </button>
      </Tooltip>
      <TeamPictureSheet
        team={team}
        teams={teams}
        groupId={groupId}
        onEdit={onEdit}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  )
}

/** A column's head. Dragging it moves the column; its menu does the same by tap. */
export function TeamHeader({
  team,
  teams,
  squad,
  place,
  groupId,
  pinned,
  onPin,
  onEdit,
  onDuplicate,
  filter,
  onFilter,
  bench,
  status,
  tips,
  onFold,
}: {
  /** Folds the column to a rail. */
  onFold?: (() => void) | undefined
  /** What the team is doing now, said first under its name. */
  status?: ReactNode
  /** The team's own suggestions, opened from its head. */
  tips?: ReactNode
  team: BoardTeam
  /** In board order. */
  teams: BoardTeam[]
  squad: Squad
  /** Where the team's page lives. Absent: no page to open. */
  place: BoardPlace | undefined
  /** Whose files a team's picture joins. */
  groupId?: GroupId | undefined
  pinned: boolean
  onPin: () => void
  onEdit: ((edit: Edit) => void) | undefined
  onDuplicate: ((team: BoardTeam) => void) | undefined
  filter: ColumnFilter
  onFilter: (filter: ColumnFilter) => void
  bench: BenchCount | undefined
}) {
  const teamName = useTeamName()
  const intl = useIntl()
  const { lineup } = team
  const { unknown } = levelOf(lineup, squad)
  /* A goal left for the shared goalkeepers is not a place to fill. */
  const free =
    lineup.slots.filter((id) => id === null).length -
    (squad.goalKept === true && lineup.slots[0] === null ? 1 : 0)
  const keeperless =
    squad.goalKept !== true &&
    squadOf(lineup).length > 0 &&
    !squadOf(lineup).some((id) => squad.byId.get(id)?.position === 'goalkeeper')
  const openLabel = intl.formatMessage({ id: 'board.team.open' }, { team: teamName(team) })
  const pinLabel = intl.formatMessage(
    { id: pinned ? 'board.team.unpin' : 'board.team.pin' },
    { team: teamName(team) },
  )

  return (
    <>
      <Badges team={team} teams={teams} squad={squad} onEdit={onEdit} bench={bench} />
      <div className="flex items-center gap-1 px-2 pt-4">
        {/* The team's own suggestions sit by its colours, where most of their fixes are made. */}
        <span data-no-drag className="flex shrink-0 items-center">
          <Avatar team={team} teams={teams} groupId={groupId} onEdit={onEdit} />
          {tips}
        </span>
        <div className="min-w-0 flex-1">
          <Name team={team} teams={teams} onEdit={onEdit} />
        </div>
        <span data-no-drag className="flex shrink-0 items-center">
          {place === undefined ? null : (
            <Tooltip label={openLabel}>
              <TeamPageLink
                place={place}
                teamId={team.id}
                aria-label={openLabel}
                data-testid={`team-open-${team.id}`}
                className="inline-flex size-9 items-center justify-center rounded-full hover:bg-surface"
              >
                <LayoutPanelTop aria-hidden="true" className="size-4.5" />
              </TeamPageLink>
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
            <TeamMenu
              team={team}
              teams={teams}
              squad={squad}
              place={place}
              groupId={groupId}
              onEdit={onEdit}
              onDuplicate={onDuplicate}
              sortable
              filter={{ value: filter, onChange: onFilter }}
              onFold={onFold}
            />
          ) : (
            /* Who only looks has no team menu, but may still narrow a column. */
            <Menu
              trigger={
                <IconButton
                  label={intl.formatMessage(
                    { id: 'board.column.filterOf' },
                    { team: teamName(team) },
                  )}
                  data-testid={`team-filter-${team.id}`}
                  className={cn('size-9', columnCount(filter) > 0 && 'bg-surface')}
                >
                  <ListFilter aria-hidden="true" className="size-4.5" />
                </IconButton>
              }
            >
              <ColumnFilterItems
                filter={filter}
                onChange={onFilter}
                testId={`team-filter-${team.id}`}
              />
              {onFold ? (
                <MenuItem icon={<ChevronsLeft />} testId={`team-fold-${team.id}`} onSelect={onFold}>
                  <FormattedMessage id="board.column.fold" />
                </MenuItem>
              ) : null}
            </Menu>
          )}
        </span>
      </div>
      <p className="truncate px-2 pb-2 text-xs text-text-muted">
        {status === undefined || status === null ? null : (
          <>
            <span className="font-semibold text-text" data-testid={`team-status-${team.id}`}>
              {status}
            </span>
            {dot}
          </>
        )}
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
