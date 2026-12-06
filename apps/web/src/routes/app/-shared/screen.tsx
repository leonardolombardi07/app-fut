import { type LinkProps } from '@tanstack/react-router'
import { fullName, initials, type GroupId } from '@repo/domain'
import { ChevronsUpDown } from 'lucide-react'
import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { FormattedMessage } from 'react-intl'
import { Button, type ButtonVariant } from '@/components/ui/button'
import { FieldHelp } from '@/components/ui/field'
import { Tooltip } from '@/components/ui/tooltip'
import { useMembershipsOf, usePlayer, useViewer } from '@/lib/data'
import { cn } from '@/lib/cn'
import { ScrollTop } from './scroll-top'
import { BackLink } from './back-link'
import { GroupMark, type GroupLook } from './group-mark'
import { GroupSwitcherSheet } from './group-switcher'
import { QuickActionsMenu } from './quick-actions/quick-actions'

/* A form reads best as one column; everything else takes the whole width. */
const widths = { form: 'mx-auto max-w-2xl', wide: '' } as const

type ScreenProps = {
  title: string
  /** Shown above the title in small caps. Without it, the group's name is. */
  kicker?: string | undefined
  /**
   * The group the screen belongs to: its mark leads the header and its name is
   * the kicker unless one is given. The header itself is the same in every
   * group: a group's colour is on its mark, never on the chrome. Left out, the
   * screen is the person's or the app's. With its `id`, and no way back, the
   * header is also where its people switch group.
   */
  group?: (GroupLook & { id?: GroupId }) | null | undefined
  /** What leads the header of a screen with no group, such as the person's avatar. */
  mark?: ReactNode
  /**
   * Where the back arrow goes when there is no earlier screen to return to;
   * otherwise it returns to that screen. Top-level screens have none.
   */
  back?: Pick<LinkProps, 'to' | 'params' | 'search'>
  /**
   * The paths the back arrow leaves in one step, however many of them were
   * opened since (`BackLink`'s `leave`), such as every page of one team.
   */
  leave?: string
  /**
   * The screen is also on the desktop rail, so from tablets up the rail is the
   * way out and the back arrow only shows on phones.
   */
  backOnPhone?: boolean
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
  /**
   * Once the screen's own heading has scrolled away, what stands in the
   * header's place instead, such as the tab being read and its filters. It
   * covers the header rather than replacing it, so nothing below it moves.
   */
  condensed?: ReactNode
  /**
   * Off for a page one step under an area that is worked on, such as a match:
   * a phone then shows no bottom bar under it (styles.css, `data-no-bar`).
   */
  bottomBar?: boolean
  className?: string
}

/**
 * The frame every signed-in screen shares: a header and a scrolling column.
 * A group's screens lead with that group's mark and name, the same way in
 * every group; everything else leads with the person's or nothing.
 */
export function Screen({
  title,
  kicker,
  group,
  mark,
  back,
  leave,
  backOnPhone = false,
  actions,
  children,
  width = 'wide',
  columns = false,
  condensed,
  bottomBar = true,
  className,
}: ScreenProps) {
  const above = kicker ?? group?.name
  return (
    /* It lays out for the width it gets, not the window's: a side panel can leave a wide window with a narrow column. */
    <div
      className={cn('@container/screen', columns && 'lg:flex lg:h-dvh lg:flex-col')}
      {...(bottomBar ? {} : { 'data-no-bar': '' })}
    >
      {/* Headers scroll away with the page; only a condensed summary is worth keeping in view. */}
      <div className={cn('z-20', condensed !== undefined && 'sticky top-0')}>
        <div className="border-b border-border bg-surface">
          <header
            data-testid="screen-header"
            /* Full width at every size: the title holds the left edge and the controls the right. */
            className={cn(
              'flex min-h-16 w-full items-center gap-2 px-4 @2xl/screen:px-8',
              group && '@2xl/screen:gap-3',
              /* Kept for its height, out of sight and out of reach, while covered. */
              condensed !== undefined && 'invisible',
            )}
          >
            {back === undefined ? null : (
              <BackLink
                {...back}
                {...(leave === undefined ? {} : { leave })}
                className={cn(backOnPhone && 'md:hidden')}
              />
            )}
            <div className="flex min-w-0 flex-1">
              {/* Only as wide as what it shows: the switcher's target stops where the title does. */}
              <div
                className={cn(
                  'relative flex min-w-0 items-center gap-2',
                  group && '@2xl/screen:gap-3',
                )}
              >
                {group ? <GroupMark group={group} /> : mark}
                <div className="min-w-0 flex-1">
                  {above === undefined ? null : group?.id !== undefined && back === undefined ? (
                    <Switch groupId={group.id} above={above} />
                  ) : (
                    <p data-testid="screen-kicker" className={kickerClass}>
                      {above}
                    </p>
                  )}
                  {/* A long title takes a second line on a phone instead of being cut. */}
                  <h1 className="line-clamp-2 font-display text-xl leading-tight break-words uppercase sm:text-2xl">
                    {title}
                  </h1>
                </div>
              </div>
            </div>
            {/* A group's hubs offer an organizer's quick actions wherever they are. */}
            {group?.id !== undefined && back === undefined ? (
              <QuickActionsMenu groupId={group.id} />
            ) : null}
            {actions}
          </header>
        </div>
        {condensed === undefined ? null : (
          <div
            data-testid="screen-condensed"
            className="absolute inset-x-0 top-0 min-h-full border-b border-border bg-surface text-text shadow-sm"
          >
            {condensed}
          </div>
        )}
      </div>
      <main
        /* Tabs leading the screen sit right under the header on a phone (styles.css, `data-lead`). */
        data-screen-main=""
        className={cn(
          'pb-nav flex w-full flex-col gap-4 px-4 pt-4 @2xl/screen:gap-6 @2xl/screen:px-8 @2xl/screen:pt-6 md:pb-10',
          widths[width],
          columns && 'lg:min-h-0 lg:flex-1 lg:overflow-hidden',
          className,
        )}
      >
        {children}
      </main>
      {/* A page that scrolls as a whole, with a header that scrolls away, gets a way back up. */}
      {columns || condensed !== undefined ? null : <ScrollTop />}
    </div>
  )
}

const kickerClass = 'truncate text-xs font-semibold tracking-wide text-text-muted uppercase'

/**
 * The kicker of a group's top-level screen. For anyone in the group it is the
 * switcher, in one group or in many (the sheet also leads to a new group and
 * to finding one), and its target covers the whole identity (mark, name and
 * title) while the title stays a heading outside the button. Someone looking
 * in from outside has nothing of theirs here to switch from.
 */
function Switch({ groupId, above }: { groupId: GroupId; above: string }) {
  const viewer = useViewer()
  const player = usePlayer(viewer.playerId)
  const memberships = useMembershipsOf(viewer.playerId)
  const [open, setOpen] = useState(false)
  const switches = memberships.some((membership) => membership.groupId === groupId)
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
  id,
  title,
  help,
  action,
  children,
}: {
  /** An anchor a link can land on (`#id`); kept clear of the sticky header when it does. */
  id?: string
  title: string
  /** An explanation of the whole section behind a "?" beside its title. */
  help?: string
  /** A link or button aligned with the title, e.g. "Ver tudo". */
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section id={id} className={cn('flex flex-col gap-2', id !== undefined && 'scroll-mt-24')}>
      <div className="flex items-baseline justify-between gap-4">
        {help === undefined ? (
          <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">{title}</h2>
        ) : (
          <div className="flex items-center gap-1">
            <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
              {title}
            </h2>
            <FieldHelp label={title} help={help} />
          </div>
        )}
        {action}
      </div>
      {children}
    </section>
  )
}

const phoneQuery = '(width < 48rem)'

function subscribePhone(listener: () => void): () => void {
  const media = window.matchMedia(phoneQuery)
  media.addEventListener('change', listener)
  return function unsubscribe() {
    media.removeEventListener('change', listener)
  }
}

/**
 * A screen's main action in its header. On a phone it is a round icon with
 * its words as the tooltip and as hidden text, so the title beside it keeps
 * the width; from tablets up it shows its words beside the icon.
 */
export function HeaderAction({
  icon,
  label,
  onClick,
  variant = 'primary',
  testId,
  onIntent,
}: {
  icon: ReactNode
  label: string
  onClick: () => void
  /** As a pointer, a finger or focus comes to it: to fetch what it opens ahead of the press. */
  onIntent?: () => void
  variant?: ButtonVariant
  testId?: string
}) {
  const phone = useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(phoneQuery).matches,
    () => false,
  )
  return (
    <Tooltip label={label} disabled={!phone}>
      <Button
        size="sm"
        variant={variant}
        data-testid={testId}
        className="max-md:size-11 max-md:px-0"
        onClick={onClick}
        onPointerEnter={onIntent}
        onFocus={onIntent}
        onTouchStart={onIntent}
      >
        <span aria-hidden="true" className="flex size-4 items-center justify-center">
          {icon}
        </span>
        <span className="max-md:sr-only">{label}</span>
      </Button>
    </Tooltip>
  )
}
