import { useBlocker } from '@tanstack/react-router'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { space } from '@/lib/punctuation'

/*
 * A table's attribute edits are a draft until saved together: the save is one
 * snapshot per player, dated alike (docs/architecture.md section 18,
 * "Attribute snapshots"). These are the controls that appear in the table's
 * header once something was changed, and what keeps the draft from being lost.
 */

/** A question with a way back and one action, its buttons in a footer that stays in view. */
function ConfirmSheet({
  open,
  title,
  description,
  confirm,
  onConfirm,
  onCancel,
  testId,
}: {
  open: boolean
  title: string
  description: string
  confirm: string
  onConfirm: () => void
  onCancel: () => void
  testId: string
}) {
  const intl = useIntl()
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel()
      }}
      title={title}
      description={description}
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId={testId}
      footer={
        /* Stacked on a phone, the way back last, nearest the thumb; side by side from there. */
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="danger" data-testid={`${testId}-confirm`} onClick={onConfirm}>
            {confirm}
          </Button>
          <Button variant="secondary" data-testid={`${testId}-stay`} onClick={onCancel}>
            <FormattedMessage id="snapshot.stay" />
          </Button>
        </div>
      }
    />
  )
}

/**
 * What is waiting to be saved, and the way to save it or let it go. Discarding
 * asks first: it throws away every change in the table at once.
 */
export function BulkBar({
  count,
  saving,
  onSave,
  onDiscard,
}: {
  /** How many people were changed. */
  count: number
  saving: boolean
  onSave: () => void
  onDiscard: () => void
}) {
  const intl = useIntl()
  const [asking, setAsking] = useState(false)
  return (
    <div
      className="@container flex flex-col gap-2 rounded-xl border border-warning bg-surface px-3 py-2"
      role="region"
      aria-label={intl.formatMessage({ id: 'snapshot.bulk.title' })}
      data-testid="attribute-bulk"
    >
      <div className="flex flex-col gap-2 @xl:flex-row @xl:items-center">
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className="font-semibold">
            <FormattedMessage id="snapshot.bulk.title" />
          </p>
          <p className="text-sm text-text-muted">
            <FormattedMessage id="snapshot.bulk.count" values={{ count }} />
            <span className="hidden @3xl:inline">
              {space}
              <FormattedMessage id="snapshot.bulk.hint" />
            </span>
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            className="max-md:min-h-11 max-md:flex-1"
            disabled={saving}
            data-testid="attribute-bulk-discard"
            onClick={() => {
              setAsking(true)
            }}
          >
            <FormattedMessage id="snapshot.bulk.discard" />
          </Button>
          <Button
            size="sm"
            className="max-md:min-h-11 max-md:flex-1"
            pending={saving}
            disabled={saving}
            data-testid="attribute-bulk-save"
            onClick={onSave}
          >
            <FormattedMessage id="snapshot.bulk.save" />
          </Button>
        </div>
      </div>
      <ConfirmSheet
        open={asking}
        title={intl.formatMessage({ id: 'snapshot.discard.title' })}
        description={intl.formatMessage({ id: 'snapshot.unsaved' }, { count })}
        confirm={intl.formatMessage({ id: 'snapshot.discard.confirm' })}
        testId="attribute-discard"
        onCancel={() => {
          setAsking(false)
        }}
        onConfirm={() => {
          setAsking(false)
          onDiscard()
        }}
      />
    </div>
  )
}

/**
 * Leaving the screen, or the page, with a draft asks first. The draft is the
 * one thing in the app that is not saved as it is made.
 */
export function LeaveGuard({ count }: { count: number }) {
  const intl = useIntl()
  const blocker = useBlocker({
    /* Only leaving the screen: a search, a filter or an opened player stay on it. */
    shouldBlockFn: ({ current, next }) => count > 0 && current.pathname !== next.pathname,
    enableBeforeUnload: count > 0,
    withResolver: true,
  })
  return (
    <ConfirmSheet
      open={blocker.status === 'blocked'}
      title={intl.formatMessage({ id: 'snapshot.leave.title' })}
      description={intl.formatMessage({ id: 'snapshot.unsaved' }, { count })}
      confirm={intl.formatMessage({ id: 'snapshot.leave.confirm' })}
      testId="attribute-leave"
      onCancel={() => {
        blocker.reset?.()
      }}
      onConfirm={() => {
        blocker.proceed?.()
      }}
    />
  )
}
