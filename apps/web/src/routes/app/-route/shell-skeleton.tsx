import { cn } from '@/lib/cn'
import { Bar } from '@/components/ui/skeleton'
import { SkeletonFor } from '../-shared/screen-skeleton'
import { useRailKnown } from './use-rail'

/**
 * The same box as `BottomNav`, so the screen beside it does not move. Drawn
 * by the server too, before this device's choice is known: then the width
 * decides, as it does until someone chooses (labels from 64rem).
 */
export function RailSkeleton() {
  const open = useRailKnown()
  return (
    <div
      aria-hidden="true"
      data-app-bar=""
      className={cn(
        'pb-bar fixed inset-x-0 bottom-0 z-30 flex w-full gap-1 border-t border-border bg-surface px-2',
        'md:sticky md:inset-auto md:top-0 md:h-dvh md:shrink-0 md:flex-col md:gap-1 md:border-t-0 md:border-r md:pt-4 md:pb-4',
        open === undefined
          ? 'md:w-18 md:px-2 lg:w-56 lg:px-3'
          : open
            ? 'md:w-56 md:px-3'
            : 'md:w-18 md:px-2',
      )}
    >
      {/* The header: the mark and name with the collapse control, or the mark alone. */}
      <span
        className={cn(
          'mb-2 hidden min-h-11 items-center gap-1 md:flex',
          open === undefined
            ? 'justify-center lg:justify-start lg:pl-2'
            : open
              ? 'pl-2'
              : 'justify-center',
        )}
      >
        {open === false ? null : (
          <>
            <Bar className={cn('size-7 shrink-0', open === undefined && 'hidden lg:block')} />
            <Bar
              className={cn('ml-1.5 h-5 min-w-0 flex-1', open === undefined && 'hidden lg:block')}
            />
          </>
        )}
        <span className="flex size-11 shrink-0 items-center justify-center">
          {open === true ? null : (
            <Bar className={cn('size-7', open === undefined && 'lg:hidden')} />
          )}
        </span>
      </span>
      {Array.from({ length: 6 }, (_, index) => (
        <span
          key={index}
          className="flex min-h-12 flex-1 items-center justify-center md:min-h-11 md:flex-none"
        >
          <Bar
            className={cn(
              'h-6 w-10',
              open === undefined ? 'md:w-10 lg:w-full' : open ? 'md:w-full' : 'md:w-10',
            )}
          />
        </span>
      ))}
    </div>
  )
}

/**
 * The address the skeleton in the document was drawn for, while that document
 * is still the server's: the offline worker answers every address under /app
 * with one page, drawn for /app itself, and hydrating a day's skeleton against
 * it is a mismatch React reports as an error on every open.
 */
export function skeletonDrawnFor(): string | undefined {
  if (typeof document === 'undefined') return undefined
  return (
    document.querySelector('[data-skeleton-for]')?.getAttribute('data-skeleton-for') ?? undefined
  )
}

export function AppSkeleton({ pathname, immersive }: { pathname: string; immersive: boolean }) {
  return (
    <div
      className={cn('min-h-dvh w-full bg-surface md:h-dvh', !immersive && 'md:flex')}
      data-skeleton-for={pathname}
    >
      {immersive ? null : <RailSkeleton />}
      <div className="scroll-page min-w-0 flex-1" data-shell-scroller="">
        <SkeletonFor pathname={pathname} />
      </div>
    </div>
  )
}
