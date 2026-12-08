import { Check } from 'lucide-react'
import { type ReactNode } from 'react'
import { Chip } from '@/components/ui/chip'
import { FieldHelp } from '@/components/ui/field'
import { cn } from '@/lib/cn'

/**
 * Each control changes the view, never the money. On a phone they scroll
 * sideways instead of stacking.
 */
export function ViewControls({
  label,
  className,
  children,
}: {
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
