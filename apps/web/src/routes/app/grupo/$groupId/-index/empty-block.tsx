import { type ReactNode } from 'react'
import { Card } from '@/components/ui/card'

/**
 * A block of the home with nothing in it yet. It holds the block's place and
 * says so, with the first action beside it when the person may take it, so
 * the home has the same blocks in the same order in every group.
 */
export function EmptyBlock({
  children,
  action,
  testId,
}: {
  /** What the block will show, in a sentence. */
  children: ReactNode
  /** The one action that starts filling it. */
  action?: ReactNode
  testId: string
}) {
  return (
    <Card className="flex flex-wrap items-center gap-x-4 gap-y-3" data-testid={testId}>
      {/* Never squeezed under a readable width: the action drops below it first. */}
      <p className="min-w-40 flex-1 text-sm text-text-muted">{children}</p>
      {action}
    </Card>
  )
}
