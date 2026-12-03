import { type MessageKey } from '@repo/i18n'
import { X } from 'lucide-react'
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
 * Where a refused or failed action is reported: one calm line at the top of the
 * screen, saying what happened in plain words. Base register, never playful.
 */
export function FailureNotice() {
  const intl = useIntl()
  const failure = useCommandFailure()
  if (!failure) return null
  return (
    <div
      role="alert"
      data-testid="failure-notice"
      className="fixed inset-x-0 top-0 z-50 mx-auto flex w-full max-w-md items-center gap-2 border-b border-danger bg-surface px-4 py-2 text-text"
    >
      <p className="min-w-0 flex-1 text-sm font-semibold">
        <FormattedMessage id={messageOf[failure.code]} />
      </p>
      <IconButton label={intl.formatMessage({ id: 'failure.dismiss' })} onClick={dismissFailure}>
        <X aria-hidden="true" />
      </IconButton>
    </div>
  )
}
