import { type ComponentProps } from 'react'
import { type GroupId, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Check, ChevronRight, PlusCircle, Search } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { GroupMark } from './group-mark'
import { useMyGroups, useNextSessions } from './my-groups'

const rowClass =
  'flex min-h-14 w-full items-center gap-3 rounded-2xl border px-3 py-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action'

/** A quieter row under the groups: a way to one more. */
const moreClass =
  'flex min-h-11 items-center gap-3 rounded-2xl px-3 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action'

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
 * the app shows, so there is nothing else to set. Below the groups, the way to
 * everything that is the person's and not one group's, then to another group:
 * one to create, or one to find. The same sheet for someone in one group as
 * for someone in many.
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
      <div className="flex flex-col gap-2">
        <GroupList viewerId={viewerId} currentId={currentId} onPick={close} />
        <Link
          to="/app/voce"
          data-testid="group-switch-you"
          className={cn(rowClass, 'border-border')}
          onClick={close}
        >
          <Avatar initials={initials} />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">
              <FormattedMessage id="nav.you" />
            </span>
            <span className="block truncate text-sm text-text-muted">
              <FormattedMessage id="groups.you.hint" />
            </span>
          </span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
        </Link>
        <Link
          to="/app/grupo/novo"
          data-testid="group-switch-new"
          className={moreClass}
          onClick={close}
        >
          <PlusCircle aria-hidden="true" className="size-5 shrink-0" />
          <FormattedMessage id="you.newGroup" />
        </Link>
        <Link
          to="/app/descobrir"
          data-testid="group-switch-discover"
          className={moreClass}
          onClick={close}
        >
          <Search aria-hidden="true" className="size-5 shrink-0" />
          <FormattedMessage id="you.discover" />
        </Link>
      </div>
    </Sheet>
  )
}
