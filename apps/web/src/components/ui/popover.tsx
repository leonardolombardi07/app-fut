import { Popover as BasePopover } from '@base-ui/react/popover'
import { type ReactElement, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** Milliseconds: long enough not to open on a pass, and to move the pointer into the card. */
const hoverDelay = 300
const hoverCloseDelay = 200

/**
 * Details behind one control, such as a table that explains a number. Not for
 * actions: those go in a Menu. Escape and a click outside close it.
 */
export function Popover({
  trigger,
  title,
  children,
  align = 'end',
  openOnHover = false,
  open,
  onOpenChange,
  className,
}: {
  /** The control that opens it. It receives the trigger props. */
  trigger: ReactElement<Record<string, unknown>>
  /** Names the panel for assistive technology, and heads it. */
  title: ReactNode
  children: ReactNode
  align?: 'start' | 'center' | 'end'
  /**
   * Also opens while the pointer rests on the trigger, for a short explanation
   * with a way on. A tap, a click or Enter still opens it, so touch and
   * keyboards reach the same card.
   */
  openOnHover?: boolean
  /** Controlled from outside, such as to shut it when an action in it moves on. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  className?: string
}) {
  return (
    <BasePopover.Root
      {...(open === undefined ? {} : { open })}
      {...(onOpenChange === undefined
        ? {}
        : {
            onOpenChange: (next: boolean) => {
              onOpenChange(next)
            },
          })}
    >
      <BasePopover.Trigger
        render={trigger}
        openOnHover={openOnHover}
        delay={hoverDelay}
        closeDelay={hoverCloseDelay}
      />
      <BasePopover.Portal>
        <BasePopover.Positioner sideOffset={6} align={align} className="z-50">
          <BasePopover.Popup
            className={cn(
              'max-h-96 w-80 max-w-dvw scroll-popup overflow-y-auto rounded-xl border border-border bg-surface p-3 text-text shadow-lg outline-none',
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
