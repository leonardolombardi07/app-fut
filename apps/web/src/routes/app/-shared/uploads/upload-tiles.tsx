import { Check, Play, RotateCcw, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import {
  cancelUpload,
  cancelUploads,
  cancellable,
  retryUpload,
  retryUploads,
  useNow,
  type UploadItem,
} from '@/lib/data'
import { useUploadSummary } from '@/lib/data/upload-summary'
import { cn } from '@/lib/cn'
import { space } from '@/lib/punctuation'

/*
 * Files of the upload queue as tiles, with how far each got and what a
 * person can do about it: take it out while it waits or goes, send it again
 * once it failed. Used by the media sheet, a venue's gallery and the list
 * the shell opens.
 */

export function UploadTiles({ items }: { items: readonly UploadItem[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4" data-testid="upload-tiles">
      {items.map((item) => (
        <UploadTile key={item.id} item={item} />
      ))}
    </ul>
  )
}

function UploadTile({ item }: { item: UploadItem }) {
  const intl = useIntl()
  const { state } = item
  const name = item.name === '' ? intl.formatMessage({ id: 'uploads.unnamed' }) : item.name
  const sent = state.kind === 'sending' ? state.sent : undefined
  return (
    <li
      className={cn(
        'relative isolate flex aspect-video flex-col justify-end overflow-hidden rounded-xl border border-border bg-surface-muted',
        state.kind === 'failed' && 'border-2 border-danger',
      )}
      data-testid="upload-tile"
      data-state={state.kind}
    >
      {item.preview === undefined ? null : (
        <img
          src={item.preview}
          alt=""
          className={cn(
            'absolute inset-0 -z-10 size-full object-cover',
            state.kind === 'waiting' && 'opacity-60',
          )}
        />
      )}
      {item.video ? (
        <span className="absolute top-1.5 left-1.5 inline-flex size-6 items-center justify-center rounded-md bg-stage/85 text-on-stage">
          <Play aria-hidden="true" className="size-3 fill-current" />
        </span>
      ) : null}
      <span className="sr-only">{name}</span>
      <div className="flex items-center gap-1.5 bg-stage/85 px-2 py-1 text-xs font-semibold text-on-stage">
        {state.kind === 'done' ? <Check aria-hidden="true" className="size-3.5 shrink-0" /> : null}
        <span className="min-w-0 truncate" role={state.kind === 'failed' ? 'alert' : undefined}>
          {sent === undefined ? (
            <FormattedMessage id="uploads.state" values={{ state: state.kind }} />
          ) : (
            <FormattedMessage id="uploads.sent" values={{ sent }} />
          )}
        </span>
      </div>
      {state.kind === 'sending' || state.kind === 'confirming' || state.kind === 'saving' ? (
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1 animate-pulse bg-action" />
      ) : null}
      {state.kind === 'failed' ? (
        <IconButton
          label={intl.formatMessage({ id: 'uploads.retry' }, { name })}
          onClick={() => {
            retryUpload(item.id)
          }}
          className="absolute inset-0 m-auto bg-surface text-text hover:bg-surface-muted"
          data-testid="upload-retry"
        >
          <RotateCcw aria-hidden="true" className="size-5" />
        </IconButton>
      ) : null}
      {cancellable(item) ? (
        <IconButton
          label={intl.formatMessage({ id: 'uploads.cancel' }, { name })}
          onClick={() => {
            cancelUpload(item.id)
          }}
          className="absolute top-1 right-1 size-8 bg-stage/70 text-on-stage hover:bg-stage"
          data-testid="upload-cancel"
        >
          <X aria-hidden="true" className="size-4" />
        </IconButton>
      ) : null}
    </li>
  )
}

/** Seconds until the queue starts again, ticking where it is shown. */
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

/** How far the files got, and when the queue starts again after a pause the server asked for. */
export function UploadOverview({ items }: { items: readonly UploadItem[] }) {
  const resumesAt = useUploadSummary()?.resumesAt
  const seconds = useSecondsUntil(resumesAt)
  const done = items.filter((item) => item.state.kind === 'done').length
  const failed = items.filter((item) => item.state.kind === 'failed').length
  return (
    <p role="status" className="text-sm text-text-muted" data-testid="upload-overview">
      <FormattedMessage id="uploads.overview" values={{ done, failed, total: items.length }} />
      {seconds === undefined || seconds === 0 ? null : (
        <>
          {space}
          <FormattedMessage id="uploads.resumes" values={{ seconds }} />
        </>
      )}
    </p>
  )
}

/**
 * The footer's actions over files: send the failed ones again, take out what
 * is left, or close and let them go on.
 */
export function UploadActions({
  items,
  batchId,
  onKeepGoing,
}: {
  items: readonly UploadItem[]
  /** Only this batch's files; every file when left out. */
  batchId?: string
  onKeepGoing: () => void
}) {
  const failed = items.filter((item) => item.state.kind === 'failed').length
  const left = items.some(cancellable)
  return (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      {left ? (
        <Button
          variant="ghost"
          onClick={() => {
            cancelUploads(batchId)
          }}
          data-testid="upload-cancel-all"
        >
          <FormattedMessage id="uploads.cancelAll" />
        </Button>
      ) : null}
      {failed > 0 ? (
        <Button
          onClick={() => {
            retryUploads(batchId)
          }}
          data-testid="upload-retry-all"
        >
          <FormattedMessage id="uploads.retryAll" values={{ count: failed }} />
        </Button>
      ) : null}
      <Button
        variant={failed > 0 ? 'secondary' : 'primary'}
        onClick={onKeepGoing}
        data-testid="upload-keep-going"
      >
        <FormattedMessage id="uploads.keepGoing" />
      </Button>
    </div>
  )
}
