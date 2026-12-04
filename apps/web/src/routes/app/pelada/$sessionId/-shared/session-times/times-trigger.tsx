import { type Session } from '@repo/domain'
import { useState, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { lazySheet } from '@/components/ui/sheet'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'

const editor = lazySheet(() => import('./times-sheet').then((module) => module.TimesSheet))

/**
 * The header's date, for an organizer: the date itself opens when the day is
 * meant to be and when it really was. A dotted underline says it can be
 * changed; its name keeps the date it shows, then what a tap does.
 */
export function TimesTrigger({
  session,
  className,
  children,
}: {
  session: Session
  className?: string
  /** The date as the header shows it. */
  children: ReactNode
}) {
  const intl = useIntl()
  const [open, setOpen] = useState(false)
  const label = intl.formatMessage({ id: 'session.times.open' })
  return (
    <>
      <Tooltip label={label}>
        <button
          type="button"
          data-testid="session-times"
          className={cn(
            'relative inline-block max-w-full min-w-0 cursor-pointer rounded-sm text-left underline decoration-text-muted decoration-dotted underline-offset-4 hover:decoration-text hover:decoration-solid focus-visible:outline-2 focus-visible:outline-action',
            /* A finger gets the 44px it needs without the line growing. */
            'pointer-coarse:after:absolute pointer-coarse:after:-inset-y-3.5 pointer-coarse:after:inset-x-0',
            className,
          )}
          {...editor.intent}
          onClick={() => {
            setOpen(true)
          }}
        >
          {/* Truncated inside, so the larger hit area around it is not clipped. */}
          <span className="block truncate">{children}</span>
          <span className="sr-only"> {label}</span>
        </button>
      </Tooltip>
      <editor.Sheet open={open} onOpenChange={setOpen} session={session} />
    </>
  )
}
