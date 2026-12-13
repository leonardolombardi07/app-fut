import { CloudOff, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { lazySheet } from '@/components/ui/sheet'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { useViewer } from '@/lib/data'
import { startQueueSummary, useQueueSummary } from '@/lib/offline/queue-summary'
import { space } from '@/lib/punctuation'

/*
 * On every screen while actions made on this device are not yet sent, or
 * were never sent: how many, and the way to the list of them
 * (docs/design/offline-day.md, section 6). Nothing shows while nothing
 * waits. It reads the count only; the outbox and the list load with the
 * sheet. Plain register: it is about trust in what was recorded.
 */

const Queue = lazySheet(() =>
  import('../-shared/queue/queue-sheet').then((module) => module.QueueSheet),
)

/** `compact`: in a header, the icon and the count alone; the words are in its name and tooltip. */
export function QueueIndicator({ compact = false }: { compact?: boolean }) {
  const intl = useIntl()
  const account = useViewer().accountId
  const summary = useQueueSummary()
  const [open, setOpen] = useState(false)
  useEffect(() => {
    startQueueSummary(account)
  }, [account])
  if (summary.waiting === 0 && summary.notSent === 0) {
    return <Queue.Sheet open={open} onOpenChange={setOpen} />
  }
  const stopped = summary.waiting === 0
  const icon = stopped ? (
    <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
  ) : (
    <CloudOff aria-hidden="true" className="size-4 shrink-0" />
  )
  if (compact) {
    const label = intl.formatMessage(
      { id: 'queueBar.label' },
      { waiting: summary.waiting, notSent: summary.notSent },
    )
    return (
      <>
        <Tooltip label={label}>
          <button
            type="button"
            onClick={() => {
              setOpen(true)
            }}
            {...Queue.intent}
            className={cn(
              'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border bg-surface px-3 text-sm font-semibold',
              stopped ? 'border-danger text-danger' : 'border-border text-text',
            )}
            data-testid="queue-indicator"
          >
            {icon}
            <span aria-hidden="true" className="tabular-nums">
              {stopped ? summary.notSent : summary.waiting}
            </span>
            <span className="sr-only">
              {label}
              {space}
              <FormattedMessage id="queueBar.open" />
            </span>
          </button>
        </Tooltip>
        <Queue.Sheet open={open} onOpenChange={setOpen} />
      </>
    )
  }
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true)
        }}
        {...Queue.intent}
        className={cn(
          'pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-full border bg-surface px-4 text-sm font-semibold shadow-md',
          stopped ? 'border-danger text-danger' : 'border-border text-text',
        )}
        data-testid="queue-indicator"
      >
        {icon}
        <span className="tabular-nums">
          <FormattedMessage
            id="queueBar.label"
            values={{ waiting: summary.waiting, notSent: summary.notSent }}
          />
        </span>
        <span className="sr-only">
          {space}
          <FormattedMessage id="queueBar.open" />
        </span>
      </button>
      <Queue.Sheet open={open} onOpenChange={setOpen} />
    </>
  )
}
