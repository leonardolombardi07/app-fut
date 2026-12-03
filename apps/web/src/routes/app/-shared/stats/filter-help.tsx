import { CircleHelp } from 'lucide-react'
import { type ReactNode } from 'react'
import { Popover } from '@/components/ui/popover'
import { cn } from '@/lib/cn'

/**
 * The explanation of a stats filter or number, one tap away and in plain
 * sight: a "?" with a few words beside what it explains, never a bare icon,
 * since people did not find one. Every stats filter that needs explaining
 * uses it, and so do numbers whose counting is not obvious (points).
 */
export function FilterHelp({
  label,
  title,
  testId,
  tone = 'base',
  children,
}: {
  /** What the button says beside its "?", e.g. "Quem conta?". */
  label: string
  /** The popover's heading: the filter's name. */
  title: string
  testId: string
  /** `stage` on the celebration register's dark cards. */
  tone?: 'base' | 'stage'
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
          className={cn(
            'inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-2 text-sm font-semibold whitespace-nowrap underline decoration-dotted underline-offset-4 md:min-h-9',
            tone === 'stage'
              ? 'text-on-stage-muted hover:bg-stage-line hover:text-on-stage focus-visible:outline-2 focus-visible:outline-volt'
              : 'text-text-muted hover:bg-surface-muted hover:text-text focus-visible:text-text',
          )}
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
