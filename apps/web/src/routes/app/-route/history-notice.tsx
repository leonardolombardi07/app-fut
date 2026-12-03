import { CircleCheck, Undo2, X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { dismissHistoryNotice, undo, useHistoryState, type HistoryNotice } from '@/lib/data'

const shownFor = 7000

/** Says what was undone, and offers undo for what took something away. */
export function HistoryNoticeBar() {
  const { notice } = useHistoryState()
  /* Always there, so a screen reader hears what is put into it. */
  return createPortal(
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-3 md:bottom-4"
    >
      {notice ? <Bar key={notice.sequence} notice={notice} /> : null}
    </div>,
    document.body,
  )
}

function Bar({ notice }: { notice: HistoryNotice }) {
  const intl = useIntl()
  /* It waits while someone is pointing at it or has focus in it. */
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (held) return
    const timer = window.setTimeout(dismissHistoryNotice, shownFor)
    return function unmount() {
      window.clearTimeout(timer)
    }
  }, [held])

  const what = intl.formatMessage({ id: notice.label.id }, notice.label.values)
  return (
    <div
      data-testid="history-notice"
      /* Done is a success; undone and redone only report, so they stay neutral. */
      className={cn(
        'pointer-events-auto flex min-h-12 max-w-md items-center gap-2 rounded-xl border-2 bg-surface pl-3 text-text shadow-lg',
        notice.kind === 'done' ? 'border-positive' : 'border-border',
      )}
      onPointerEnter={() => {
        setHeld(true)
      }}
      onPointerLeave={() => {
        setHeld(false)
      }}
      onFocus={() => {
        setHeld(true)
      }}
      onBlur={() => {
        setHeld(false)
      }}
    >
      {notice.kind === 'done' ? (
        <CircleCheck aria-hidden="true" className="size-5 shrink-0 text-positive" />
      ) : (
        <Undo2 aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
      )}
      <p className="min-w-0 text-sm font-semibold first-letter:uppercase">
        {notice.kind === 'done' ? (
          what
        ) : (
          <FormattedMessage
            id={notice.kind === 'undone' ? 'history.undone' : 'history.redone'}
            values={{ what }}
          />
        )}
      </p>
      {notice.kind === 'done' ? (
        <button
          type="button"
          data-testid="toast-undo"
          className="min-h-11 rounded-lg px-3 text-sm font-semibold underline"
          onClick={undo}
        >
          <FormattedMessage id="history.undo" />
        </button>
      ) : null}
      <IconButton
        label={intl.formatMessage({ id: 'history.dismiss' })}
        onClick={dismissHistoryNotice}
      >
        <X aria-hidden="true" className="size-4" />
      </IconButton>
    </div>
  )
}
