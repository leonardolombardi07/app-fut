import { FormattedMessage } from 'react-intl'
import { useState } from 'react'
import { Button, buttonClass } from '@/components/ui/button'
import { goTo, verifyLink } from '../-shared/account-api'
import { Frame, Notice } from '../-shared/frame'
import { useFragment } from './fragment'

/**
 * Where the link in a sign-in email lands (`/entrar/confirmar#{secret}`).
 * Only the button below spends the secret: a mail scanner that opens every
 * link it finds therefore does not use it up. The button posts it to
 * `/api/account/verify`, which takes it from this page only (its origin is
 * checked), signs the browser in and says where to go: `/entrar/pronto`.
 * Nothing else spends a link: a GET of it is not answered.
 */
export function Confirm() {
  const secret = useFragment()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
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
      {failed ? (
        <Notice tone="danger">
          <FormattedMessage id="signIn.failed" />
        </Notice>
      ) : null}
      <Button
        size="court"
        fullWidth
        pending={busy}
        data-testid="sign-in-confirm-go"
        onClick={() => {
          setBusy(true)
          setFailed(false)
          void verifyLink(secret).then((answer) => {
            if (answer.ok) {
              /* The secret leaves the address bar once it is spent. */
              window.history.replaceState(null, '', window.location.pathname)
              goTo(answer.body.next)
              return
            }
            setBusy(false)
            setFailed(true)
          })
        }}
      >
        <FormattedMessage id="signIn.confirm.action" />
      </Button>
    </Frame>
  )
}
