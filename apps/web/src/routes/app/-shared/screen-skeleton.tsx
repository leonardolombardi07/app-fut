import { type ReactNode } from 'react'
import { FormattedMessage } from 'react-intl'
import { cn } from '@/lib/cn'
import { GroupMark, GroupPaint, type GroupLook } from './group-mark'

/*
 * What a screen shows while its own reads arrive: the frame of `Screen` (a
 * header of the same height, the same paddings) and blocks shaped like the
 * screen's body, so nothing moves when the real one replaces it. Reads no
 * data: whatever it shows is handed to it.
 */

const bar = 'block animate-pulse rounded bg-surface-muted'
const block = 'block animate-pulse rounded-2xl bg-surface-muted'

/** A pulsing bar standing in for a line of text or a control. */
export function Bar({ className }: { className: string }) {
  return <span className={cn(bar, className)} />
}

/** A pulsing block standing in for a card. */
export function Block({ className }: { className: string }) {
  return <span className={cn(block, className)} />
}

export function ScreenSkeleton({
  group,
  title,
  children,
}: {
  /** The group the screen belongs to, when already known: its colour and mark fill the header. */
  group?: GroupLook | undefined
  /** The screen's title, when it does not depend on what is loading. */
  title?: string | undefined
  /** Blocks shaped like the screen's body; a generic column of cards without. */
  children?: ReactNode
}) {
  return (
    <div role="status" aria-busy="true" className="@container/screen" data-testid="screen-loading">
      <span className="sr-only">
        <FormattedMessage id="data.loading" />
      </span>
      <GroupPaint colour={group?.colour} className="border-b border-border bg-surface">
        <div
          aria-hidden="true"
          className={cn(
            'flex min-h-16 w-full items-center gap-2 px-4 @2xl/screen:px-8',
            group && '@2xl/screen:gap-3',
          )}
        >
          {group ? <GroupMark group={group} onHeader /> : null}
          <div className="min-w-0 flex-1">
            {group ? (
              <p className="truncate text-xs font-semibold tracking-wide text-text-muted uppercase">
                {group.name}
              </p>
            ) : null}
            {title === undefined ? (
              <span className={cn(bar, 'my-1 h-6 w-48 max-w-full')} />
            ) : (
              <p className="truncate font-display text-2xl leading-tight uppercase">{title}</p>
            )}
          </div>
        </div>
      </GroupPaint>
      <div
        aria-hidden="true"
        className="pb-nav flex min-h-dvh w-full flex-col gap-4 px-4 pt-4 @2xl/screen:gap-6 @2xl/screen:px-8 @2xl/screen:pt-6 md:pb-10"
      >
        {children ?? <CardsSkeleton />}
      </div>
    </div>
  )
}

/**
 * The frame of `SessionHub` (a pelada's pages) while their reads arrive: the
 * header with its title and facts, the areas as chips, then the day's cards.
 */
export function HubSkeleton({
  group,
  title,
}: {
  group?: GroupLook | undefined
  /** The pelada's name or date, when already known. */
  title?: ReactNode
}) {
  return (
    <>
      <div role="status" aria-busy="true" className="@container/hub" data-testid="session-loading">
        <span className="sr-only">
          <FormattedMessage id="data.loading" />
        </span>
        <GroupPaint colour={group?.colour} className="border-b border-border bg-surface">
          <div
            aria-hidden="true"
            className="flex w-full flex-col gap-1 pb-2 @6xl/hub:flex-row @6xl/hub:items-center @6xl/hub:gap-6 @6xl/hub:py-2 @6xl/hub:pr-8"
          >
            <div className="flex min-h-16 min-w-0 flex-1 items-center gap-2 px-4 @2xl/hub:px-8">
              <Bar className="size-11 shrink-0 rounded-full" />
              {group ? <GroupMark group={group} onHeader className="@max-lg/hub:hidden" /> : null}
              <div className="min-w-0 flex-1">
                {title === undefined ? (
                  <Bar className="my-1 h-6 w-48 max-w-full" />
                ) : (
                  <p className="truncate font-display text-2xl leading-tight uppercase">{title}</p>
                )}
                <Bar className="my-0.5 h-3 w-56 max-w-full" />
              </div>
            </div>
            {/* The areas: chips from a tablet up, the bottom bar below. */}
            <div className="hidden gap-1.5 overflow-hidden px-4 md:flex @2xl/hub:px-8 @6xl/hub:px-0">
              {Array.from({ length: 5 }, (_, index) => (
                <Bar key={index} className="h-9 w-24 shrink-0 rounded-full" />
              ))}
            </div>
          </div>
        </GroupPaint>
        <div
          aria-hidden="true"
          className="pb-nav flex min-h-dvh w-full flex-col gap-4 px-4 pt-4 @2xl/hub:px-8 md:pb-10"
        >
          <Block className="h-40" />
          <div className="grid grid-cols-1 gap-4 @3xl/hub:grid-cols-2">
            <Block className="h-48" />
            <Block className="h-48" />
          </div>
        </div>
      </div>
      {/* Stands in for `HubBar`, so the app's bar does not show and then give way to it. */}
      <div
        aria-hidden="true"
        data-hub-bar=""
        className="pb-bar fixed inset-x-0 bottom-0 z-30 flex w-full border-t border-border bg-surface px-2 md:hidden"
      >
        {Array.from({ length: 5 }, (_, index) => (
          <span key={index} className="flex min-h-12 flex-1 items-center justify-center">
            <Bar className="h-6 w-10" />
          </span>
        ))}
      </div>
    </>
  )
}

/**
 * Whichever frame the screen at this address has, before anything about it
 * is known: the shell's fallback, so the frame does not change on arrival.
 */
export function SkeletonFor({ pathname }: { pathname: string }) {
  /* The board and the scoreboard own the whole screen, with no hub. */
  const hub = pathname.startsWith('/app/pelada/') && !/\/(campo|placar)$/.test(pathname)
  return hub ? <HubSkeleton /> : <ScreenSkeleton />
}

/** A screen's body when its shape is not known: a few cards. */
export function CardsSkeleton() {
  return (
    <>
      <span className={cn(block, 'h-40')} />
      <span className={cn(block, 'h-20')} />
      <span className={cn(block, 'h-20')} />
    </>
  )
}

/** A section's title over its content, as `Section` lays them out. */
export function SectionSkeleton({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className={cn(bar, 'h-4 w-32')} />
      {children}
    </div>
  )
}
