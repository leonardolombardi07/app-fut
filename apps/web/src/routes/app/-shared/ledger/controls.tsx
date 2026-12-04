import { Check } from 'lucide-react'
import { type ReactNode } from 'react'
import { Chip } from '@/components/ui/chip'
import { FieldHelp } from '@/components/ui/field'
import { cn } from '@/lib/cn'

/**
 * How the caixa is shown, in one bar at its top: each control changes the
 * view, never the money. Built to take more controls side by side; on a
 * phone they scroll sideways in one row instead of stacking.
 */
export function ViewControls({
  label,
  className,
  children,
}: {
  /** What the bar is, for screen readers. */
  label: string
  className?: string
  children: ReactNode
}) {
  return (
    <div
      role="toolbar"
      aria-label={label}
      data-testid="ledger-controls"
      className={cn(
        'scroll-strip flex items-center gap-1 overflow-x-auto max-md:[&>*]:shrink-0 md:flex-wrap',
        className,
      )}
    >
      {children}
    </div>
  )
}

/** One on-or-off way of seeing the caixa, as a chip, with what it does a tap away. */
export function ViewToggle({
  label,
  help,
  checked,
  onCheckedChange,
  testId,
}: {
  label: string
  help: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  testId: string
}) {
  return (
    <span className="flex items-center gap-3 pr-2">
      <Chip
        active={checked}
        data-testid={testId}
        onClick={() => {
          onCheckedChange(!checked)
        }}
      >
        {checked ? <Check aria-hidden="true" className="size-4" /> : null}
        {label}
      </Chip>
      <FieldHelp label={label} help={help} />
    </span>
  )
}
