import { type ReactNode } from 'react'
import { FormattedMessage } from 'react-intl'
import { cn } from '@/lib/cn'

/*
 * The frame of `Screen` (a header of the same height, the same paddings), so
 * nothing moves when the real one replaces it. Reads no data.
 */

const bar = 'block animate-pulse rounded bg-surface-muted'
const block = 'block animate-pulse rounded-2xl bg-surface-muted'

export function Bar({ className }: { className: string }) {
  return <span className={cn(bar, className)} />
}

export function Block({ className }: { className: string }) {
  return <span className={cn(block, className)} />
}

/*
 * The group's mark comes in as an element (`<GroupMark zoomable={false} />`):
 * the shell's own skeleton is drawn from here before the data layer has
 * arrived, and `GroupMark` reads it.
 */
export function ScreenSkeleton({
  mark,
  groupName,
  title,
  children,
}: {
  /** The group's mark, beside its name. */
  mark?: ReactNode
  groupName?: string | undefined
  /** When it does not depend on what is loading. */
  title?: string | undefined
  /** Blocks shaped like the screen's body; a generic column of cards without. */
  children?: ReactNode
}) {
  return (
    <div role="status" aria-busy="true" className="@container/screen" data-testid="screen-loading">
      <span className="sr-only">
        <FormattedMessage id="data.loading" />
      </span>
      <div className="border-b border-border bg-surface">
        <div
          aria-hidden="true"
          className={cn(
            'flex min-h-16 w-full items-center gap-2 px-4 @2xl/screen:px-8',
            groupName !== undefined && '@2xl/screen:gap-3',
          )}
        >
          {mark}
          <div className="min-w-0 flex-1">
            {groupName === undefined ? null : (
              <p className="truncate text-xs font-semibold tracking-wide text-text-muted uppercase">
                {groupName}
              </p>
            )}
            {title === undefined ? (
              <span className={cn(bar, 'my-1 h-6 w-48 max-w-full')} />
            ) : (
              <p className="truncate font-display text-2xl leading-tight uppercase">{title}</p>
            )}
          </div>
        </div>
      </div>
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
 * The frame of `SessionHub` and `ChampionshipHub`: the title and its tools,
 * the facts under it, the areas on a row of their own.
 */
export function HubSkeleton({
  mark,
  title,
  areas = 7,
}: {
  /** The group's mark; give it `@max-lg/hub:hidden`, as the hub hides it when narrow. */
  mark?: ReactNode
  title?: ReactNode
  /** How many area chips the hub has: a pelada's seven, a championship's five and "Mais". */
  areas?: number
}) {
  return (
    <>
      <div role="status" aria-busy="true" className="@container/hub" data-testid="session-loading">
        <span className="sr-only">
          <FormattedMessage id="data.loading" />
        </span>
        <div className="border-b border-border bg-surface">
          <div aria-hidden="true" className="flex w-full flex-col gap-1 md:pb-2">
            <div className="flex min-h-14 min-w-0 flex-1 items-center gap-2 px-4 @lg/hub:min-h-16 @lg/hub:py-1 @2xl/hub:px-8">
              <Bar className="size-11 shrink-0 rounded-full" />
              {mark}
              <div className="min-w-0 flex-1">
                {title === undefined ? (
                  <Bar className="my-1 h-6 w-48 max-w-full" />
                ) : (
                  <p className="truncate font-display text-2xl leading-tight uppercase">{title}</p>
                )}
                <Bar className="my-0.5 h-3 w-56 max-w-full" />
              </div>
              {/* Sharing and "..." on a phone; the most used tools beside them from a tablet. */}
              <Bar className="size-11 shrink-0 rounded-full sm:size-9" />
              <Bar className="hidden size-9 shrink-0 rounded-full sm:block" />
              <Bar className="hidden size-9 shrink-0 rounded-full sm:block" />
              <Bar className="size-11 shrink-0 rounded-full sm:size-9" />
            </div>
            {/* About as wide as the areas' chips, so the row does not move when they come. */}
            <div className="hidden gap-1.5 overflow-hidden px-4 md:flex @2xl/hub:px-8">
              {Array.from({ length: areas }, (_, index) => (
                <Bar key={index} className="h-9 w-28 shrink-0 rounded-full" />
              ))}
            </div>
          </div>
        </div>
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

/** The shell's fallback, so the frame does not change on arrival. */
export function SkeletonFor({ pathname }: { pathname: string }) {
  /* The board and the scoreboard own the whole screen, with no hub. */
  if (pathname.startsWith('/app/pelada/') && !/\/(campo|placar)$/.test(pathname)) {
    return <HubSkeleton />
  }
  /* A championship's areas: not its creation, nor a game's page, which has no areas. */
  if (
    /^\/app\/campeonatos\/(?!novo(\/|$))[^/]+/.test(pathname) &&
    !/\/jogos\/[^/]+/.test(pathname)
  ) {
    return <HubSkeleton areas={6} />
  }
  /* A dark screen from the first frame: a light one first would flash. */
  if (pathname.endsWith('/retrospectiva')) return <StageSkeleton />
  return <ScreenSkeleton />
}

function StageSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 flex flex-col justify-center gap-6 bg-stage px-6 md:px-16"
    >
      <span className="h-32 w-4/5 max-w-2xl animate-pulse rounded-2xl bg-stage-raised motion-reduce:animate-none md:h-64" />
      <span className="h-12 w-3/5 max-w-lg animate-pulse rounded-xl bg-stage-raised motion-reduce:animate-none" />
    </div>
  )
}

export function CardsSkeleton() {
  return (
    <>
      <span className={cn(block, 'h-40')} />
      <span className={cn(block, 'h-20')} />
      <span className={cn(block, 'h-20')} />
    </>
  )
}

/** As `Section` lays them out. */
export function SectionSkeleton({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className={cn(bar, 'h-4 w-32')} />
      {children}
    </div>
  )
}
