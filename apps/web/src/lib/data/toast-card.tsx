import { type MessageKey } from '@repo/i18n'
import { useIntl } from 'react-intl'
import { Toast } from '@/components/ui/toast'
import { useFormat } from '@/lib/format'
import { dismissToast, type Toast as Shown } from './toast-store'

const failureOf: Record<(Shown & { kind: 'failure' })['code'], MessageKey> = {
  forbidden: 'failure.forbidden',
  unauthenticated: 'failure.unauthenticated',
  conflict: 'failure.conflict',
  notFound: 'failure.notFound',
  invalid: 'failure.invalid',
  simulated: 'failure.simulated',
  unavailable: 'failure.unavailable',
  limited: 'failure.limited',
  network: 'failure.network',
  contract: 'failure.unknown',
  unknown: 'failure.unknown',
}

/** A failure is read, not glanced at; an offer to put something back is short on purpose. */
const shownFor = { failure: 9000, removed: 7000 }

/** Loaded when the first toast shows, or once the page is idle (`Toaster`). */
export function ToastCard({ toast }: { toast: Shown }) {
  const intl = useIntl()
  const format = useFormat()
  const labels = { dismiss: intl.formatMessage({ id: 'failure.dismiss' }) }
  return (
    <>
      {toast.kind === 'failure' ? (
        <Toast
          key={toast.sequence}
          tone="danger"
          duration={shownFor.failure}
          labels={labels}
          onDismiss={dismissToast}
          testId="failure-notice"
        >
          {toast.code === 'limited' && toast.openAt !== undefined
            ? intl.formatMessage(
                { id: 'failure.limitedUntil' },
                { time: format.retryTime(toast.openAt) },
              )
            : toast.reason === undefined
              ? intl.formatMessage({ id: failureOf[toast.code] })
              : intl.formatMessage(
                  { id: `refusal.${toast.reason.id}` },
                  { subject: toast.reason.subject ?? 'other' },
                )}
          {toast.reference === undefined ? null : (
            <span
              className="block text-xs font-normal text-text-muted tabular-nums select-all"
              data-testid="failure-reference"
            >
              {intl.formatMessage({ id: 'failure.reference' }, { code: toast.reference })}
            </span>
          )}
        </Toast>
      ) : toast.kind === 'notSaved' ? (
        <Toast
          key={toast.sequence}
          tone="danger"
          duration={shownFor.failure}
          labels={labels}
          onDismiss={dismissToast}
          testId="not-saved-notice"
        >
          {toast.count > toast.listed
            ? intl.formatMessage({ id: 'failure.notSaved' }, { count: toast.count - toast.listed })
            : null}
          {toast.listed === 0 ? null : (
            <span className="block">
              {intl.formatMessage({ id: 'failure.notSavedListed' }, { count: toast.listed })}
            </span>
          )}
        </Toast>
      ) : (
        <Toast
          key={toast.sequence}
          tone="removed"
          duration={shownFor.removed}
          action={{ label: intl.formatMessage({ id: 'toast.undo' }), onClick: toast.undo }}
          labels={labels}
          onDismiss={dismissToast}
          testId="removed-notice"
        >
          {intl.formatMessage({ id: toast.label.id }, toast.label.values)}
        </Toast>
      )}
    </>
  )
}
