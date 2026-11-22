import { type ReactNode } from 'react'

/** What to show when a list has nothing yet: say why, and offer the next step. */
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  /** The one action that fills this space, usually a button or a link. */
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border px-6 py-10 text-center">
      <p className="text-lg font-semibold">{title}</p>
      {description === undefined ? null : <p className="text-sm text-text-muted">{description}</p>}
      {action === undefined ? null : <div className="mt-3">{action}</div>}
    </div>
  )
}
