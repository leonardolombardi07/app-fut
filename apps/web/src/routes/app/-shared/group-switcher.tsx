import { type ComponentProps } from 'react'
import { can, type GroupId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Check, ChevronRight, Trophy } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { useMayFoundGroup } from '@/lib/data'
import { dot } from '@/lib/punctuation'
import { DiscoverIcon, NewGroupIcon } from './destination-icons'
import { GroupMark } from './group-mark'
import { ItemClock } from './item-clock'
import { useMyGroups, useNextSessions, type MyGroup } from './my-groups'

const rowClass =
  'flex min-h-14 w-full items-center gap-3 rounded-2xl border px-3 py-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action'

/** Each row is a whole target of at least 44px (`sheetRowClass`). */
export const sheetCardClass =
  'flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border'

export const sheetRowClass =
  'flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-action'

/** On a tile the size of a group's mark beside it. */
export function RowIcon({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-muted md:size-11"
    >
      {children}
    </span>
  )
}

/** Reads only the memberships the shell already has, so it costs the sheet nothing. */
export function GroupsCard({
  groups,
  currentId,
  onPick,
}: {
  groups: readonly MyGroup[]
  currentId: GroupId | undefined
  onPick: () => void
}) {
  const intl = useIntl()
  const current = groups.filter(({ group }) => group.id === currentId)
  const others = groups.filter(({ group }) => group.id !== currentId)
  const { newChampionship, newGroup } = useCreateOffers(groups)
  return (
    <ul
      className={sheetCardClass}
      aria-label={intl.formatMessage({ id: 'groups.title' })}
      data-testid="groups-card"
    >
      {[...current, ...others].map(({ group, role }) => {
        const here = group.id === currentId
        return (
          <li key={group.id}>
            <Link
              to="/app/grupo/$groupId"
              params={{ groupId: group.id }}
              data-testid={`group-${group.id}`}
              className={sheetRowClass}
              {...(here ? { 'aria-current': 'page' as const } : {})}
              onClick={onPick}
            >
              <GroupMark group={group} zoomable={false} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{group.name}</span>
                <span className="block truncate text-sm font-normal text-text-muted">
                  <FormattedMessage id={`member.role.${role}`} />
                </span>
              </span>
              {here ? <Check aria-hidden="true" className="size-5 shrink-0" /> : null}
            </Link>
          </li>
        )
      })}
      {newChampionship ? (
        <li>
          <Link
            to="/app/campeonatos/novo"
            data-testid="group-switch-new-championship"
            className={sheetRowClass}
            onClick={onPick}
          >
            <RowIcon>
              <Trophy className="size-5" />
            </RowIcon>
            <span className="min-w-0 flex-1 truncate">
              <FormattedMessage id="you.newChampionship" />
            </span>
          </Link>
        </li>
      ) : null}
      {newGroup ? (
        <li>
          <Link
            to="/app/grupo/novo"
            data-testid="group-switch-new"
            className={sheetRowClass}
            onClick={onPick}
          >
            <RowIcon>
              <NewGroupIcon className="size-5" />
            </RowIcon>
            <span className="min-w-0 flex-1 truncate">
              <FormattedMessage id="you.newGroup" />
            </span>
          </Link>
        </li>
      ) : null}
    </ul>
  )
}

/**
 * What the reader is offered to create (C27.13): a group only when they may
 * make one (`useMayFoundGroup`: by invitation for now), and a championship
 * when they organize a group or may make one for it. Nothing until known.
 */
export function useCreateOffers(groups: readonly MyGroup[]): {
  newChampionship: boolean
  newGroup: boolean
} {
  const mayFound = useMayFoundGroup() === true
  const organizes = groups.some(({ role }) => can(role, 'competition.manage'))
  return { newChampionship: organizes || mayFound, newGroup: mayFound }
}

/** Each with its next pelada in view, so picking one rarely needs a look inside first. */
export function GroupList({
  currentId,
  onPick,
  columns = false,
}: {
  currentId?: GroupId | undefined
  onPick?: () => void
  /** As many columns as fit, for a screen; a sheet keeps one. */
  columns?: boolean
}) {
  const intl = useIntl()
  const mine = useMyGroups()
  const next = useNextSessions()
  return (
    <ul
      className={cn('grid gap-2', columns ? 'grid-cards' : 'grid-cols-1')}
      data-testid="group-list"
    >
      {mine.map(({ group, role }) => {
        const current = group.id === currentId
        const session = next.get(group.id)
        /* Each group's next day on its own clock, named when the reader could take it for their own. */
        const coming =
          session === undefined ? (
            intl.formatMessage({ id: 'groups.next.none' })
          ) : session.status === 'live' ? (
            intl.formatMessage({ id: 'session.status.live' })
          ) : (
            <ItemClock timeZone={group.timeZone}>
              {({ format, note }) =>
                [
                  intl.formatMessage(
                    { id: 'groups.next' },
                    {
                      day: format.shortDay(session.startsAt),
                      time: format.time(session.startsAt),
                    },
                  ),
                  note(session.startsAt),
                ]
                  .filter((part) => part !== undefined)
                  .join(dot)
              }
            </ItemClock>
          )
        return (
          <li key={group.id} className="flex">
            <Link
              to="/app/grupo/$groupId"
              params={{ groupId: group.id }}
              data-testid={`group-${group.id}`}
              className={cn(rowClass, current ? 'border-text' : 'border-border')}
              {...(current ? { 'aria-current': 'page' as const } : {})}
              {...(onPick === undefined ? {} : { onClick: onPick })}
            >
              <GroupMark group={group} zoomable={false} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{group.name}</span>
                {/* Two lines at most: a phone keeps the next day and its clock in sight. */}
                <span className="line-clamp-2 text-sm text-text-muted">
                  {intl.formatMessage({ id: `member.role.${role}` })}
                  {dot}
                  {coming}
                </span>
              </span>
              {current ? (
                <Check aria-hidden="true" className="size-5 shrink-0" />
              ) : (
                <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
              )}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

/** Drawn only while open or closing: closed, it costs the screen nothing. */
export function GroupSwitcherSheet(props: ComponentProps<typeof GroupSwitcherSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <GroupSwitcherSheetContent {...props} />
    </WhileOpen>
  )
}

/**
 * Switching group is going to that group's home: the address says which group
 * the app shows, so there is nothing else to set. The same cards as the
 * phone's "Mais", without the group's screens.
 */
function GroupSwitcherSheetContent({
  currentId,
  initials,
  open,
  onOpenChange,
}: {
  currentId: GroupId | undefined
  initials: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const intl = useIntl()
  const mine = useMyGroups()
  function close() {
    onOpenChange(false)
  }
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'groups.title' })}
    >
      <div className="flex flex-col gap-4">
        <GroupsCard groups={mine} currentId={currentId} onPick={close} />
        <ul className={sheetCardClass} aria-label={intl.formatMessage({ id: 'nav.allGroups' })}>
          <li>
            <Link
              to="/app/voce"
              data-testid="group-switch-you"
              className={sheetRowClass}
              onClick={close}
            >
              <Avatar initials={initials} />
              <span className="min-w-0 flex-1">
                <span className="block">
                  <FormattedMessage id="nav.you" />
                </span>
                <span className="block truncate text-sm font-normal text-text-muted">
                  <FormattedMessage id="groups.you.hint" />
                </span>
              </span>
            </Link>
          </li>
          <li>
            <Link
              to="/app/descobrir"
              data-testid="group-switch-discover"
              className={sheetRowClass}
              onClick={close}
            >
              <RowIcon>
                <DiscoverIcon className="size-5" />
              </RowIcon>
              <span className="min-w-0 flex-1 truncate">
                <FormattedMessage id="nav.discover" />
              </span>
            </Link>
          </li>
        </ul>
      </div>
    </Sheet>
  )
}
