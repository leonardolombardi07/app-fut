import { Link, type LinkProps } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'
import { useGroup, useHomeGroupId, useViewer } from '@/lib/data'
import { cn } from '@/lib/cn'
import { GroupMark, GroupPaint, type GroupLook } from './group-mark'
import { HistoryControls } from './history-controls'

/* A form reads best as one column; everything else takes the whole width. */
const widths = { form: 'mx-auto max-w-2xl', wide: '' } as const

type ScreenProps = {
  title: string
  /** Shown above the title in small caps. Without it, the group's name is. */
  kicker?: string
  /**
   * The group the screen belongs to: its mark leads the header, its name is the
   * kicker unless one is given, and its colour, if it has one, fills the header.
   * Left out, it is the group the app is showing; `null` is none.
   */
  group?: GroupLook | null | undefined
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
 * Every header wears a group, so the app always says whose it is showing.
 */
export function Screen(props: ScreenProps) {
  return props.group === undefined ? <CurrentGroupScreen {...props} /> : <Frame {...props} />
}

/* Split so that screens which pass their group never query the current one. */
function CurrentGroupScreen(props: ScreenProps) {
  const viewer = useViewer()
  const groupId = useHomeGroupId(viewer.playerId)
  return groupId === undefined ? (
    <Frame {...props} group={null} />
  ) : (
    <HomeGroupScreen {...props} groupId={groupId} />
  )
}

function HomeGroupScreen({
  groupId,
  ...props
}: ScreenProps & { groupId: NonNullable<ReturnType<typeof useHomeGroupId>> }) {
  const group = useGroup(groupId)
  return <Frame {...props} group={group ?? null} />
}

function Frame({
  title,
  kicker,
  group,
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
          {group ? <GroupMark group={group} onHeader /> : null}
          <div className="min-w-0 flex-1">
            {above === undefined ? null : (
              <p
                data-testid="screen-kicker"
                className="truncate text-xs font-semibold tracking-wide text-text-muted uppercase"
              >
                {above}
              </p>
            )}
            <h1 className="truncate font-display text-2xl leading-tight uppercase">{title}</h1>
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
