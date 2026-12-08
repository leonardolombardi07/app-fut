import { useBlocker } from '@tanstack/react-router'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { space } from '@/lib/punctuation'

/*
 * A table's attribute edits are a draft until saved together, one snapshot per
 * player (architecture.md 18 "Attribute snapshots").
 */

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

/** Discarding asks first: it throws away every change in the table at once. */
export function BulkBar({
  count,
  conflicts = 0,
  compact = false,
  saving,
  onSave,
  onDiscard,
}: {
  count: number
  /** How many of them someone else saved since the draft first touched them. */
  conflicts?: number
  /** One line, for under a full-screen editor where height is short. */
  compact?: boolean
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
      <div
        className={cn(
          'flex gap-2',
          compact ? 'flex-row items-center' : 'flex-col @xl:flex-row @xl:items-center',
        )}
      >
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className={cn('font-semibold', compact && 'sr-only @xl:not-sr-only')}>
            <FormattedMessage id="snapshot.bulk.title" />
          </p>
          <p className="text-sm text-text-muted">
            <FormattedMessage id="snapshot.bulk.count" values={{ count }} />
            <span className={cn('hidden', !compact && '@3xl:inline')}>
              {space}
              <FormattedMessage id="snapshot.bulk.hint" />
            </span>
          </p>
          {conflicts > 0 ? (
            <p className="text-sm" data-testid="attribute-bulk-conflicts">
              <FormattedMessage id="snapshot.bulk.conflicts" values={{ count: conflicts }} />
            </p>
          ) : null}
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            className={cn('max-md:min-h-11', !compact && 'max-md:flex-1')}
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
            className={cn('max-md:min-h-11', !compact && 'max-md:flex-1')}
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
 * Leaving the screen, or the page, with a draft asks first: the draft is not
 * saved as it is made (architecture.md 19).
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
