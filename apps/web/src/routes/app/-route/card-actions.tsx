import { type ReactNode } from 'react'

export const actionClass =
  'flex min-h-10 min-w-0 items-center gap-2 rounded-lg px-2 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action'

export const actionIconClass = 'size-4 shrink-0 text-text-muted'

/** The link to the whole area. */
export const openClass =
  'flex min-h-10 items-center justify-center rounded-lg text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action'

/** Each action is an `li` holding one link; `null` when the viewer may do none of them. */
export function CardActions({
  label,
  children,
  open,
}: {
  label: string
  children: ReactNode
  /** The link to the whole area, below the actions. */
  open: ReactNode
}) {
  return (
    <div className="mt-1 flex flex-col gap-1 border-t border-border pt-1">
      {children === null ? null : (
        <nav aria-label={label}>
          <ul className="grid grid-cols-2 gap-1">{children}</ul>
        </nav>
      )}
      {open}
    </div>
  )
}
