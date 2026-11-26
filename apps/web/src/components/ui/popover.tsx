import { Popover as BasePopover } from '@base-ui/react/popover'
import { type ReactElement, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

/**
 * Details behind one control, such as a table that explains a number. Not for
 * actions: those go in a Menu. Escape and a click outside close it.
 */
export function Popover({
  trigger,
  title,
  children,
  align = 'end',
  className,
}: {
  /** The control that opens it. It receives the trigger props. */
  trigger: ReactElement<Record<string, unknown>>
  /** Names the panel for assistive technology, and heads it. */
  title: ReactNode
  children: ReactNode
  align?: 'start' | 'center' | 'end'
  className?: string
}) {
  return (
    <BasePopover.Root>
      <BasePopover.Trigger render={trigger} />
      <BasePopover.Portal>
        <BasePopover.Positioner sideOffset={6} align={align} className="z-50">
          <BasePopover.Popup
            className={cn(
              'max-h-96 w-80 max-w-dvw overflow-y-auto rounded-xl border border-border bg-surface p-3 text-text shadow-lg outline-none',
              className,
            )}
          >
            <BasePopover.Title className="mb-2 text-sm font-semibold">{title}</BasePopover.Title>
            {children}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  )
}
