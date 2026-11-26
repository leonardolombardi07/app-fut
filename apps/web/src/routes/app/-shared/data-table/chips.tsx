import { X } from 'lucide-react'
import { type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { space } from '@/lib/punctuation'

/*
 * The small pieces a table's toolbar is made of, shared by the people tables
 * (the roster's attributes, the statistics) so they read and behave alike.
 */

/** A small chip: 44px tall on a phone, compact where there is a mouse. */
export function SmallChip({
  active,
  testId,
  onClick,
  children,
}: {
  active: boolean
  testId: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      data-testid={testId}
      onClick={onClick}
      className={cn(
        'relative inline-flex min-h-11 shrink-0 items-center rounded-full border px-3 text-xs font-semibold whitespace-nowrap md:min-h-8',
        active
          ? 'border-action bg-action text-on-action'
          : 'border-border text-text hover:bg-surface-muted',
      )}
    >
      {children}
    </button>
  )
}

export function ChipDivider() {
  return <span aria-hidden="true" className="my-2 w-px shrink-0 bg-border md:my-1.5" />
}

/** A filter that is on, said in words, that takes itself off when pressed. */
export function ActiveFilter({
  children,
  testId,
  onRemove,
}: {
  children: ReactNode
  testId: string
  onRemove: () => void
}) {
  const intl = useIntl()
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onRemove}
      className="relative inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-surface-muted pr-2 pl-3 text-xs font-semibold md:min-h-7"
    >
      {children}
      <span className="sr-only">
        {space}
        {intl.formatMessage({ id: 'attribute.table.filter.remove' })}
      </span>
      <X aria-hidden="true" className="size-3" />
    </button>
  )
}
