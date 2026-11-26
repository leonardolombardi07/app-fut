import { type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Tooltip } from './tooltip'

type IconButtonProps = Omit<ComponentProps<'button'>, 'aria-label' | 'children'> & {
  /** Names the action. Used as the accessible name and as the tooltip. */
  label: string
  children: ReactNode
  tone?: 'default' | 'onStage'
  /** Off only when something else shows on hover, such as a menu that opens on hover. */
  tooltip?: boolean
}

/** A button that shows only an icon. The label is required, never optional. */
export function IconButton({
  label,
  children,
  tone = 'default',
  tooltip = true,
  className,
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <Tooltip label={label} disabled={!tooltip}>
      <button
        type={type}
        aria-label={label}
        className={cn(
          'inline-flex size-11 shrink-0 items-center justify-center rounded-full',
          'transition-transform active:scale-90 disabled:opacity-50',
          tone === 'default' ? 'text-text hover:bg-surface-muted' : 'text-on-stage',
          className,
        )}
        {...props}
      >
        {children}
      </button>
    </Tooltip>
  )
}
