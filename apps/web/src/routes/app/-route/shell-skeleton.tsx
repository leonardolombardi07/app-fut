import { cn } from '@/lib/cn'
import { Bar, SkeletonFor } from '../-shared/screen-skeleton'
import { useRail } from './use-rail'

/** The same box as `BottomNav`, so the screen beside it does not move. */
export function RailSkeleton() {
  const rail = useRail()
  return (
    <div
      aria-hidden="true"
      data-app-bar=""
      className={cn(
        'pb-bar fixed inset-x-0 bottom-0 z-30 flex w-full gap-1 border-t border-border bg-surface px-2',
        'md:sticky md:inset-auto md:top-0 md:h-dvh md:shrink-0 md:flex-col md:gap-1 md:border-t-0 md:border-r md:pt-4 md:pb-4',
        rail.open ? 'md:w-56 md:px-3' : 'md:w-18 md:px-2',
      )}
    >
      {/* The header: the mark and name with the collapse control, or the mark alone. */}
      <span
        className={cn(
          'mb-2 hidden min-h-11 items-center gap-1 md:flex',
          rail.open ? 'pl-2' : 'justify-center',
        )}
      >
        {rail.open ? (
          <>
            <Bar className="size-7 shrink-0" />
            <Bar className="ml-1.5 h-5 min-w-0 flex-1" />
          </>
        ) : null}
        <span className="flex size-11 shrink-0 items-center justify-center">
          {rail.open ? null : <Bar className="size-7" />}
        </span>
      </span>
      {Array.from({ length: 6 }, (_, index) => (
        <span
          key={index}
          className="flex min-h-12 flex-1 items-center justify-center md:min-h-11 md:flex-none"
        >
          <Bar className={cn('h-6 w-10', rail.open ? 'md:w-full' : 'md:w-10')} />
        </span>
      ))}
    </div>
  )
}

export function AppSkeleton({ pathname, immersive }: { pathname: string; immersive: boolean }) {
  return (
    <div className={cn('min-h-dvh w-full bg-surface md:h-dvh', !immersive && 'md:flex')}>
      {immersive ? null : <RailSkeleton />}
      <div className="scroll-page min-w-0 flex-1" data-shell-scroller="">
        <SkeletonFor pathname={pathname} />
      </div>
    </div>
  )
}
