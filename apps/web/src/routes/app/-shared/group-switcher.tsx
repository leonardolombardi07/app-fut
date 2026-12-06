import { type ComponentProps } from 'react'
import { type GroupId, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Check, ChevronRight } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { DiscoverIcon, NewGroupIcon } from './destination-icons'
import { GroupMark } from './group-mark'
import { useMyGroups, useNextSessions, type MyGroup } from './my-groups'

const rowClass =
  'flex min-h-14 w-full items-center gap-3 rounded-2xl border px-3 py-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action'

/**
 * A rounded card of rows, as an account switcher groups them (C15.4): one
 * card for the groups, one for a group's screens, one for the person's own.
 * Each row is a whole target of at least 44px (`sheetRowClass`).
 */
export const sheetCardClass =
  'flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border'

export const sheetRowClass =
  'flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-action'

/** An icon in a row of a sheet's card, on a tile the size of a group's mark beside it. */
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

/**
 * The first card of the account sheets: the group on screen, marked with a
 * check, then the person's other groups, each a tap away, and last the way to
 * one more. The same card in the phone's "Mais" and in the switcher that the
 * rail's head and the group tab open, for every group and every role. Reads
 * only the memberships the shell already has, so it costs the sheet nothing.
 */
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
              <GroupMark group={group} />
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
    </ul>
  )
}

/**
 * The groups a person is in, each a way into its home with its next pelada
 * in view, so picking one rarely needs a look inside first. The same list is
 * the switcher's and the one on the person's own screen.
 */
export function GroupList({
  viewerId,
  currentId,
  onPick,
  columns = false,
}: {
  viewerId: PlayerId
  /** The group on screen, marked as where the person is. */
  currentId?: GroupId | undefined
  onPick?: () => void
  /** As many columns as fit the room, for a screen; a sheet keeps one. */
  columns?: boolean
}) {
  const intl = useIntl()
  const format = useFormat()
  const mine = useMyGroups(viewerId)
  const next = useNextSessions()
  return (
    <ul
      className={cn('grid gap-2', columns ? 'grid-cards' : 'grid-cols-1')}
      data-testid="group-list"
    >
      {mine.map(({ group, role }) => {
        const current = group.id === currentId
        const session = next.get(group.id)
        const coming =
          session === undefined
            ? intl.formatMessage({ id: 'groups.next.none' })
            : session.status === 'live'
              ? intl.formatMessage({ id: 'session.status.live' })
              : intl.formatMessage(
                  { id: 'groups.next' },
                  { day: format.shortDay(session.startsAt), time: format.time(session.startsAt) },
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
              <GroupMark group={group} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{group.name}</span>
                <span className="block truncate text-sm text-text-muted">
                  {[intl.formatMessage({ id: `member.role.${role}` }), coming].join(dot)}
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
 * phone's "Mais" (C15.4), without the group's screens, which the rail and the
 * screen's own header already show: the groups, ending with the way to one
 * more, then what is the person's and not one group's. The same sheet for
 * someone in one group as for someone in many.
 */
function GroupSwitcherSheetContent({
  viewerId,
  currentId,
  initials,
  open,
  onOpenChange,
}: {
  viewerId: PlayerId
  currentId: GroupId | undefined
  /** For the person's own row. */
  initials: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const intl = useIntl()
  const mine = useMyGroups(viewerId)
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
