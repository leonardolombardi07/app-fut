import { type MessageKey } from '@repo/i18n'
import { CircleAlert, X } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { dismissFailure, useCommandFailure, type CommandFailure } from './failure-store'

const messageOf: Record<CommandFailure['code'], MessageKey> = {
  forbidden: 'failure.forbidden',
  unauthenticated: 'failure.unauthenticated',
  conflict: 'failure.conflict',
  notFound: 'failure.notFound',
  invalid: 'failure.invalid',
  network: 'failure.network',
  contract: 'failure.unknown',
  unknown: 'failure.unknown',
}

/**
 * Where a refused or failed action is reported: one line at the top of the
 * screen, unmistakably an error (danger border and icon), saying what
 * happened in plain words. Base register, never playful.
 */
export function FailureNotice() {
  const intl = useIntl()
  const failure = useCommandFailure()
  if (!failure) return null
  return (
    <div
      role="alert"
      data-testid="failure-notice"
      className="fixed inset-x-3 top-3 z-60 mx-auto flex max-w-md items-center gap-3 rounded-xl border-2 border-danger bg-surface py-2 pr-2 pl-4 text-text shadow-lg"
    >
      <CircleAlert aria-hidden="true" className="size-5 shrink-0 text-danger" />
      <p className="min-w-0 flex-1 text-sm font-semibold">
        <FormattedMessage id={messageOf[failure.code]} />
      </p>
      <IconButton label={intl.formatMessage({ id: 'failure.dismiss' })} onClick={dismissFailure}>
        <X aria-hidden="true" />
      </IconButton>
    </div>
  )
}
