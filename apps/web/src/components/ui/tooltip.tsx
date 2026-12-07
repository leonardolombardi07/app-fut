import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import { type ReactElement, type ReactNode } from 'react'

/** Wrap the app once so tooltips share one delay. */
export function TooltipProvider({ children }: { children: ReactNode }) {
  return <BaseTooltip.Provider delay={400}>{children}</BaseTooltip.Provider>
}

type TooltipProps = (
  | {
      label: string
      card?: never
    }
  | {
      /** Seen on hover only: the control must say the same in its own words. */
      card: ReactNode
      label?: never
    }
) & {
  children: ReactElement<Record<string, unknown>>
  side?: 'top' | 'right' | 'bottom' | 'left'
  /** Such as when a menu that opens on hover already explains the control. */
  disabled?: boolean
}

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
