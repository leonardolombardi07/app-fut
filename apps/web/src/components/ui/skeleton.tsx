import { type ReactNode } from 'react'
import { FormattedMessage } from 'react-intl'
import { cn } from '@/lib/cn'

/*
 * Stand-ins drawn while code or data arrives, shaped like what replaces them,
 * so nothing moves when it comes. They are for the eye: `Loading` around them
 * says it to a screen reader once.
 */

export function Bar({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('block animate-pulse rounded bg-surface-muted', className)}
    />
  )
}

export function Block({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('block animate-pulse rounded-2xl bg-surface-muted', className)}
    />
  )
}

/** A region still loading: announced once, its stand-ins hidden from assistive technology. */
export function Loading({
  className,
  testId,
  children,
}: {
  className?: string
  testId?: string
  /** Shaped like what comes; a generic column of blocks without. */
  children?: ReactNode
}) {
  return (
    <div role="status" aria-busy="true" className={className} data-testid={testId}>
      <span className="sr-only">
        <FormattedMessage id="data.loading" />
      </span>
      {children ?? <BodySkeleton />}
    </div>
  )
}

/** In a heading whose text is not here yet: it still names what it heads to a screen reader. */
export function TitleLoading() {
  return (
    <>
      <span className="sr-only">
        <FormattedMessage id="data.loading" />
      </span>
      <Bar className="my-1 h-5 w-40 max-w-full" />
    </>
  )
}

/** The body of a panel or sheet whose own shape is not drawn: a heading and a few blocks. */
export function BodySkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Bar className="h-4 w-40" />
      <Block className="h-24" />
      <Block className="h-16" />
      <Block className="h-16" />
    </div>
  )
}
