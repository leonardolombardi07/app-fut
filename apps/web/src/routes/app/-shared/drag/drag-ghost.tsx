import { type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/cn'

/**
 * What follows the pointer while dragging. On the body, because an ancestor
 * with a transform would capture `position: fixed`. The tilt is on an element
 * of its own: the outer one's transform is its position.
 */
export function DragGhost({
  ghostRef,
  tilted = false,
  children,
}: {
  ghostRef: (element: HTMLElement | null) => void
  tilted?: boolean
  children: ReactNode
}) {
  return createPortal(
    <div
      ref={ghostRef}
      aria-hidden="true"
      inert
      className="pointer-events-none fixed top-0 left-0 z-50"
    >
      <div className={cn(tilted && 'rotate-3')}>{children}</div>
    </div>,
    document.body,
  )
}
