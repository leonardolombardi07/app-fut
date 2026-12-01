import { Link, type LinkProps } from '@tanstack/react-router'
import { fullName, initials, type GroupId } from '@repo/domain'
import { ArrowLeft, ChevronsUpDown } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'
import { useMembershipsOf, usePlayer, useViewer } from '@/lib/data'
import { cn } from '@/lib/cn'
import { GroupMark, GroupPaint, type GroupLook } from './group-mark'
import { GroupSwitcherSheet } from './group-switcher'
import { HistoryControls } from './history-controls'

/* A form reads best as one column; everything else takes the whole width. */
const widths = { form: 'mx-auto max-w-2xl', wide: '' } as const

type ScreenProps = {
  title: string
  /** Shown above the title in small caps. Without it, the group's name is. */
  kicker?: string | undefined
  /**
   * The group the screen belongs to: its mark leads the header, its name is the
   * kicker unless one is given, and its colour, if it has one, fills the header.
   * Left out, the screen is the person's or the app's and its header stays
   * plain. With its `id`, and no way back, the header is also where someone in
   * several groups switches.
   */
  group?: (GroupLook & { id?: GroupId }) | null | undefined
  /** What leads the header of a screen with no group, such as the person's avatar. */
  mark?: ReactNode
  /** Where the back arrow goes. Top-level screens have none. */
  back?: Pick<LinkProps, 'to' | 'params' | 'search'>
  /** Controls at the right edge of the header. */
  actions?: ReactNode
  children: ReactNode
  /** `form` for one column to read or fill in; otherwise a screen uses the room it is given. */
  width?: keyof typeof widths
  /**
   * From desktop width up, the screen is exactly as tall as the window and the
   * page itself never scrolls: its columns (panes beside a main column) each
   * scroll on their own. Phones keep the one scrolling page.
   */
  columns?: boolean
  className?: string
}

/**
 * The frame every signed-in screen shares: a header and a scrolling column.
 * A group's screens wear that group; everything else has a plain header, so
 * the header alone says whether this is one group's or the person's own.
 */
export function Screen({
  title,
  kicker,
  group,
  mark,
  back,
  actions,
  children,
  width = 'wide',
  columns = false,
  className,
}: ScreenProps) {
  const intl = useIntl()
  const above = kicker ?? group?.name
  return (
    <div className={cn(columns && 'lg:flex lg:h-dvh lg:flex-col')}>
      <GroupPaint
        colour={group?.colour}
        className="sticky top-0 z-20 border-b border-border bg-surface"
      >
        <header
          data-testid="screen-header"
          /* Full width at every size: the title holds the left edge and the controls the right. */
          className={cn(
            'flex min-h-16 w-full items-center gap-2 px-4 md:px-8',
            group && 'md:gap-3',
          )}
        >
          {back === undefined ? null : (
            <Tooltip label={intl.formatMessage({ id: 'common.back' })}>
              <Link
                {...back}
                aria-label={intl.formatMessage({ id: 'common.back' })}
                data-testid="screen-back"
                className="-ml-2 inline-flex size-11 items-center justify-center rounded-full hover:bg-surface-muted"
              >
                <ArrowLeft aria-hidden="true" />
              </Link>
            </Tooltip>
          )}
          <div className="flex min-w-0 flex-1">
            {/* Only as wide as what it shows: the switcher's target stops where the title does. */}
            <div className={cn('relative flex min-w-0 items-center gap-2', group && 'md:gap-3')}>
              {group ? <GroupMark group={group} onHeader /> : mark}
              <div className="min-w-0 flex-1">
                {above === undefined ? null : group?.id !== undefined && back === undefined ? (
                  <Switch groupId={group.id} above={above} />
                ) : (
                  <p data-testid="screen-kicker" className={kickerClass}>
                    {above}
                  </p>
                )}
                <h1 className="truncate font-display text-2xl leading-tight uppercase">{title}</h1>
              </div>
            </div>
          </div>
          <HistoryControls />
          {actions}
        </header>
      </GroupPaint>
      <main
        className={cn(
          'pb-nav flex w-full flex-col gap-4 px-4 pt-4 md:gap-6 md:px-8 md:pt-6 md:pb-10',
          widths[width],
          columns && 'lg:min-h-0 lg:flex-1 lg:overflow-hidden',
          className,
        )}
      >
        {children}
      </main>
    </div>
  )
}

const kickerClass = 'truncate text-xs font-semibold tracking-wide text-text-muted uppercase'

/**
 * The kicker of a group's top-level screen. For someone in several groups it
 * is the switcher, and its target covers the whole identity (mark, name and
 * title) while the title stays a heading outside the button.
 */
function Switch({ groupId, above }: { groupId: GroupId; above: string }) {
  const viewer = useViewer()
  const player = usePlayer(viewer.playerId)
  const memberships = useMembershipsOf(viewer.playerId)
  const [open, setOpen] = useState(false)
  const switches =
    memberships.length > 1 && memberships.some((membership) => membership.groupId === groupId)
  if (!switches) {
    return (
      <p data-testid="screen-kicker" className={kickerClass}>
        {above}
      </p>
    )
  }
  return (
    <>
      <button
        type="button"
        data-testid="group-switch"
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true)
        }}
        className={cn(
          kickerClass,
          'flex max-w-full items-center gap-1 rounded-sm after:absolute after:-inset-1',
        )}
      >
        <span data-testid="screen-kicker" className="truncate">
          {above}
        </span>
        <ChevronsUpDown aria-hidden="true" className="size-3.5 shrink-0" />
        <span className="sr-only">
          <FormattedMessage id="groups.switch.label" />
        </span>
      </button>
      <GroupSwitcherSheet
        viewerId={viewer.playerId}
        currentId={groupId}
        initials={player ? initials(fullName(player)) : ''}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  )
}

/** A titled group of content inside a screen. */
export function Section({
  title,
  action,
  children,
}: {
  title: string
  /** A link or button aligned with the title, e.g. "Ver tudo". */
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}
