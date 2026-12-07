import { createFileRoute, redirect } from '@tanstack/react-router'
import { useSyncExternalStore } from 'react'
import { FormattedMessage } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { prototypeEnabled } from '@/lib/data/prototype'
import { pageHead } from '@/lib/head'
import { Frame, Notice } from './-shared/frame'

/*
 * Where the link in a sign-in email lands. Its secret is in the address's
 * fragment, which no server sees, and only the button below spends it: a
 * mail scanner that opens every link it finds therefore does not use it up.
 * The button hands it to Better Auth's own check, which signs the browser in
 * and goes on to `/entrar/pronto`.
 */
export const Route = createFileRoute('/entrar/confirmar')({
  beforeLoad: () => {
    if (prototypeEnabled) throw redirect({ to: '/app' })
  },
  head: () => pageHead({ title: 'meta.signIn.confirm.title', hidden: true }),
  ssr: false,
  component: Confirm,
})

/* The fragment changes only by loading a page, so there is nothing to listen to. */
function never(): () => void {
  return function unsubscribe() {
    /* Nothing was subscribed to. */
  }
}

function secretOf(): string {
  return window.location.hash.slice(1)
}

function Confirm() {
  const secret = useSyncExternalStore(never, secretOf, () => '')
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
