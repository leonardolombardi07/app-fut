import { cn } from '@/lib/cn'
import { Bar, SkeletonFor } from '../-shared/screen-skeleton'
import { useRail } from './use-rail'

/*
 * The shell while its own reads arrive: the rail (or the phone's bar) at the
 * width the real one will have, so the screen beside it does not move.
 */

/** Stands in for `BottomNav`: the same box, its items as bars. */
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

/** The whole signed-in frame while the shell's reads arrive. */
export function AppSkeleton({ pathname, immersive }: { pathname: string; immersive: boolean }) {
  return (
    <div className={cn('min-h-dvh w-full bg-surface', !immersive && 'md:flex')}>
      {immersive ? null : <RailSkeleton />}
      <div className="min-w-0 flex-1">
        <SkeletonFor pathname={pathname} />
      </div>
    </div>
  )
}
