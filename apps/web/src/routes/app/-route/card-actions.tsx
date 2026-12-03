import { type ReactNode } from 'react'

/** One action of a rail card: a link to a tab, a section or a task inside the area. */
export const actionClass =
  'flex min-h-10 min-w-0 items-center gap-2 rounded-lg px-2 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action'

export const actionIconClass = 'size-4 shrink-0 text-text-muted'

/** The link at the very foot of a rail card, to the whole area. */
export const openClass =
  'flex min-h-10 items-center justify-center rounded-lg text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action'

/**
 * The foot of a rail card: shortcuts straight to where something is done (a
 * tab, a section, a new expense), two to a row, so the card is more than a
 * preview; then the link to the whole area. Each action is an `li` holding one
 * link; `null` when the viewer may do none of them.
 */
export function CardActions({
  label,
  children,
  open,
}: {
  /** Names the actions for screen readers, which reach them as a navigation. */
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
