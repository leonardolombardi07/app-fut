import { CircleHelp } from 'lucide-react'
import { type ReactNode } from 'react'
import { Popover } from '@/components/ui/popover'

/**
 * The explanation of a stats filter, one tap away and in plain sight: a "?"
 * with a word or two beside the filter it explains, never a bare icon, since
 * people did not find one. Every stats filter that needs explaining uses it.
 */
export function FilterHelp({
  label,
  title,
  testId,
  children,
}: {
  /** What the button says beside its "?", e.g. "Quem conta?". */
  label: string
  /** The popover's heading: the filter's name. */
  title: string
  testId: string
  children: ReactNode
}) {
  return (
    <Popover
      openOnHover
      align="start"
      title={title}
      className="w-72 text-sm leading-relaxed"
      trigger={
        <button
          type="button"
          data-testid={testId}
          className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-2 text-sm font-semibold whitespace-nowrap text-text-muted underline decoration-dotted underline-offset-4 hover:bg-surface-muted hover:text-text focus-visible:text-text md:min-h-9"
        >
          <CircleHelp aria-hidden="true" className="size-4" />
          {label}
        </button>
      }
    >
      {children}
    </Popover>
  )
}
