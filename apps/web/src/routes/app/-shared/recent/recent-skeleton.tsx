import { FormattedMessage } from 'react-intl'
import { cn } from '@/lib/cn'

/*
 * Imports no data on purpose: the rail's cards show it while their own code
 * is still arriving, so it must be in the shell's script already.
 */

const bar = 'animate-pulse rounded bg-surface-muted'

/**
 * The latest peladas and championships while they load, shaped like their
 * rows (icon, date, a muted line, the facts), so nothing jumps when they
 * arrive. One skeleton for the group's home and the rail's cards.
 */
export function RecentSkeleton({
  count = 3,
  density = 'page',
}: {
  count?: number
  density?: 'page' | 'menu'
}) {
  return (
    <div role="status" aria-busy="true" data-testid="recent-loading">
      <span className="sr-only">
        <FormattedMessage id="data.loading" />
      </span>
      <ul aria-hidden="true" className="flex flex-col divide-y divide-border">
        {Array.from({ length: count }, (_, index) => (
          <li
            key={index}
            className={cn('flex items-start gap-3', density === 'page' ? 'px-4 py-3' : 'px-2 py-2')}
          >
            <span className="mt-0.5 size-5 shrink-0 animate-pulse rounded-full bg-surface-muted" />
            <span className="flex min-w-0 flex-1 flex-col gap-2 py-1">
              <span className={cn(bar, 'h-4 w-2/5')} />
              <span className={cn(bar, 'h-3 w-3/5')} />
              <span className="flex gap-3">
                <span className={cn(bar, 'h-3 w-16')} />
                <span className={cn(bar, 'h-3 w-20')} />
                <span className={cn(bar, 'h-3 w-12')} />
              </span>
            </span>
            {density === 'page' ? (
              <span className="mt-1 h-5 w-16 shrink-0 animate-pulse rounded-full bg-surface-muted" />
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}
