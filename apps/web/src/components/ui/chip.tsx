import { type ComponentProps } from 'react'
import { cn } from '@/lib/cn'

/** The look of a chip, for what is a link and not a button. */
export function chipClass(active: boolean): string {
  return cn(
    'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border disabled:opacity-50 px-4 text-sm font-semibold whitespace-nowrap md:min-h-9',
    active
      ? 'border-action bg-action text-on-action'
      : 'border-border text-text hover:bg-surface-muted',
  )
}

type ChipProps = Omit<ComponentProps<'button'>, 'aria-pressed'> & {
  active: boolean
}

/** One of a few choices that wrap onto as many lines as they need. */
export function Chip({ active, className, type = 'button', ...props }: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={active}
      className={cn(chipClass(active), className)}
      {...props}
    />
  )
}
