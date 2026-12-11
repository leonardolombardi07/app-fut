import { CloudUpload, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { FormattedMessage } from 'react-intl'
import { lazySheet } from '@/components/ui/sheet'
import { useNow } from '@/lib/data/clock'
import { useUploadSummary } from '@/lib/data/upload-summary'
import { cn } from '@/lib/cn'
import { dot, space } from '@/lib/punctuation'

/*
 * On every screen while files are on their way or failed: how far they got,
 * and the way to the list of them. It reads the queue's one-line summary
 * only; the queue and its list load with the sheet.
 */

const Uploads = lazySheet(() =>
  import('../-shared/uploads/uploads-sheet').then((module) => module.UploadsSheet),
)

export function UploadsIndicator() {
  const summary = useUploadSummary()
  const [open, setOpen] = useState(false)
  const seconds = useSecondsUntil(summary?.resumesAt)
  if (summary === undefined) return <Uploads.Sheet open={open} onOpenChange={setOpen} />
  const values = { done: summary.done, total: summary.total, failed: summary.failed }
  const failing = summary.pending === 0 && summary.failed > 0
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true)
        }}
        {...Uploads.intent}
        className={cn(
          'bottom-over-actions fixed left-4 z-30 inline-flex min-h-11 items-center gap-2 rounded-full border bg-surface px-4 text-sm font-semibold shadow-md md:right-4 md:left-auto',
          failing ? 'border-danger text-danger' : 'border-border text-text',
        )}
        data-testid="uploads-indicator"
      >
        {failing ? (
          <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
        ) : (
          <CloudUpload aria-hidden="true" className="size-4 shrink-0 animate-pulse" />
        )}
        <span className="tabular-nums">
          <FormattedMessage
            id="uploadsBar.label"
            values={{ ...values, pending: summary.pending }}
          />
          {failing || seconds === undefined || seconds === 0 ? null : (
            <>
              {dot}
              <FormattedMessage id="uploadsBar.resumes" values={{ seconds }} />
            </>
          )}
        </span>
        <span className="sr-only">
          {space}
          <FormattedMessage id="uploadsBar.open" />
        </span>
      </button>
      <Uploads.Sheet open={open} onOpenChange={setOpen} />
    </>
  )
}

/** Seconds until the queue starts again, ticking in this element only. */
function useSecondsUntil(at: number | undefined): number | undefined {
  const [, setTick] = useState(0)
  useEffect(() => {
    if (at === undefined) return
    const timer = window.setInterval(() => {
      setTick((tick) => tick + 1)
    }, 1000)
    return () => {
      window.clearInterval(timer)
    }
  }, [at])
  const now = Date.parse(useNow())
  return at === undefined ? undefined : Math.max(0, Math.ceil((at - now) / 1000))
}
