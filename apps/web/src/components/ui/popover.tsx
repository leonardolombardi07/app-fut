import { Popover as BasePopover } from '@base-ui/react/popover'
import { type ReactElement, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** Milliseconds: long enough not to open on a pass, and to move the pointer into the card. */
const hoverDelay = 300
const hoverCloseDelay = 200

/** Not for actions: those go in a Menu. */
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
  trigger: ReactElement<Record<string, unknown>>
  title: ReactNode
  children: ReactNode
  align?: 'start' | 'center' | 'end'
  /** A tap, a click or Enter still opens it, so touch and keyboards reach the same card. */
  openOnHover?: boolean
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
