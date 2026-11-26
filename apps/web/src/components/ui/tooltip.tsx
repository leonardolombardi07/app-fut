import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import { type ReactElement, type ReactNode } from 'react'

/** Wrap the app once so tooltips share one delay. */
export function TooltipProvider({ children }: { children: ReactNode }) {
  return <BaseTooltip.Provider delay={400}>{children}</BaseTooltip.Provider>
}

type TooltipProps = (
  | {
      /** Short description of what the control does. */
      label: string
      card?: never
    }
  | {
      /**
       * Richer details as a small light card, such as chips with their names.
       * Seen on hover only: the control must say the same in its own words.
       */
      card: ReactNode
      label?: never
    }
) & {
  /** The control itself. It receives the trigger props. */
  children: ReactElement<Record<string, unknown>>
  /** Where it opens. Beside the control on a vertical rail, above it elsewhere. */
  side?: 'top' | 'right' | 'bottom' | 'left'
  /** Keeps it shut, such as when a menu that opens on hover already explains the control. */
  disabled?: boolean
}

/**
 * Mounted on the page body above everything else, including sticky bars, the
 * rail, sheets and full screen views, and kept inside the window: it flips or
 * shifts rather than being cut at an edge.
 */
export function Tooltip({ label, card, children, side = 'top', disabled = false }: TooltipProps) {
  return (
    <BaseTooltip.Root disabled={disabled}>
      <BaseTooltip.Trigger render={children} />
      <BaseTooltip.Portal>
        <BaseTooltip.Positioner side={side} sideOffset={8} collisionPadding={8} className="z-50">
          {card === undefined ? (
            <BaseTooltip.Popup className="max-w-xs rounded-md bg-action px-2 py-1 text-xs font-medium text-on-action">
              {label}
            </BaseTooltip.Popup>
          ) : (
            <BaseTooltip.Popup className="max-w-xs rounded-xl border border-border bg-surface p-3 text-sm text-text shadow-lg">
              {card}
            </BaseTooltip.Popup>
          )}
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  )
}
