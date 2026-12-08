import { FormattedMessage } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { Frame, Notice } from '../-shared/frame'
import { useFragment } from './fragment'

/**
 * Where the link in a sign-in email lands (`/entrar/confirmar#{secret}`).
 * Only the button below spends the secret: a mail scanner that opens every
 * link it finds therefore does not use it up. The button hands it to Better
 * Auth's own check, which signs the browser in and goes on to `/entrar/pronto`.
 */
export function Confirm() {
  const secret = useFragment()
  if (!/^[A-Za-z0-9]{20,100}$/.test(secret)) {
    return (
      <Frame
        title={<FormattedMessage id="signIn.confirm.title" />}
        testId="sign-in-confirm-missing"
      >
        <Notice tone="danger">
          <FormattedMessage id="signIn.confirm.missing" />
        </Notice>
        <a href="/entrar" className={buttonClass({ variant: 'secondary', fullWidth: true })}>
          <FormattedMessage id="signIn.confirm.again" />
        </a>
      </Frame>
    )
  }
  return (
    <Frame title={<FormattedMessage id="signIn.confirm.title" />} testId="sign-in-confirm">
      <p className="text-lg text-text-muted">
        <FormattedMessage id="signIn.confirm.body" />
      </p>
      <Button
        size="court"
        fullWidth
        data-testid="sign-in-confirm-go"
        onClick={() => {
          const check = new URLSearchParams({
            token: secret,
            callbackURL: '/entrar/pronto',
            newUserCallbackURL: '/entrar/pronto',
            errorCallbackURL: '/entrar?erro=link',
          })
          /* The secret leaves the address bar before it is spent. */
          window.history.replaceState(null, '', window.location.pathname)
          window.location.assign(`/api/auth/magic-link/verify?${check.toString()}`)
        }}
      >
        <FormattedMessage id="signIn.confirm.action" />
      </Button>
    </Frame>
  )
}
