import { type MessageKey } from '@repo/i18n'
import { useIntl } from 'react-intl'
import { Toast, ToastRegion } from '@/components/ui/toast'
import { dismissToast, useToast, type Toast as Shown } from './toast-store'

const failureOf: Record<(Shown & { kind: 'failure' })['code'], MessageKey> = {
  forbidden: 'failure.forbidden',
  unauthenticated: 'failure.unauthenticated',
  conflict: 'failure.conflict',
  notFound: 'failure.notFound',
  invalid: 'failure.invalid',
  network: 'failure.network',
  contract: 'failure.unknown',
  unknown: 'failure.unknown',
}

/** A failure is read, not glanced at; an offer to put something back is short on purpose. */
const shownFor = { failure: 9000, removed: 7000 }

/**
 * The app's toasts, one at a time: a refused or failed action, in plain words
 * and unmistakably an error; or something taken away on one tap, with
 * "Desfazer". Where it sits is `ToastRegion`'s business.
 */
export function Toaster() {
  const intl = useIntl()
  const toast = useToast()
  const labels = { dismiss: intl.formatMessage({ id: 'failure.dismiss' }) }
  return (
    <ToastRegion>
      {toast === undefined ? null : toast.kind === 'failure' ? (
        <Toast
          key={toast.sequence}
          tone="danger"
          duration={shownFor.failure}
          labels={labels}
          onDismiss={dismissToast}
          testId="failure-notice"
        >
          {intl.formatMessage({ id: failureOf[toast.code] })}
          {toast.reference === undefined ? null : (
            <span
              className="block text-xs font-normal text-text-muted tabular-nums select-all"
              data-testid="failure-reference"
            >
              {intl.formatMessage({ id: 'failure.reference' }, { code: toast.reference })}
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
    </ToastRegion>
  )
}
