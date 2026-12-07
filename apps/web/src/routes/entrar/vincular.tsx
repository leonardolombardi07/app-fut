import { createFileRoute, redirect } from '@tanstack/react-router'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { FormattedMessage } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { prototypeEnabled } from '@/lib/data/prototype'
import { returnCookieText } from '@/lib/data/wire'
import { pageHead } from '@/lib/head'
import {
  accountState,
  goTo,
  previewClaim,
  takeClaim,
  type ClaimPreview,
} from './-shared/account-api'
import { Frame, Notice } from './-shared/frame'

/*
 * A claim link: `/entrar/vincular#{secret}`, made by an organizer for
 * someone they added, or by the operator. Signed out, the person signs in
 * first and comes back here. Signed in, the page shows whose profile it is
 * and the person confirms: their account becomes that player (`account.ts`).
 * The secret is the fragment, so it reaches no server's log, and is sent
 * only in a request's body.
 */
export const Route = createFileRoute('/entrar/vincular')({
  beforeLoad: () => {
    if (prototypeEnabled) throw redirect({ to: '/app' })
  },
  head: () => pageHead({ title: 'meta.signIn.claim.title', hidden: true }),
  ssr: false,
  component: Claim,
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

type Refusal = 'bad' | 'hasPlayer' | 'taken' | 'minor' | 'failed'

type Step =
  | { kind: 'loading' }
  | { kind: 'signedOut' }
  | { kind: 'open'; claim: ClaimPreview & { state: 'open' } }
  | { kind: 'refused'; why: Refusal }

const refusalMessage = {
  bad: 'signIn.claim.bad',
  hasPlayer: 'signIn.claim.hasPlayer',
  taken: 'signIn.claim.taken',
  minor: 'signIn.claim.minor',
  failed: 'signIn.failed',
} as const

function refusalOf(code: string | undefined): Refusal {
  if (code === 'badLink' || code === 'invalid') return 'bad'
  if (code === 'hasPlayer' || code === 'taken' || code === 'minor') return code
  return 'failed'
}

function Claim() {
  const secret = useSyncExternalStore(never, secretOf, () => '')
  const [step, setStep] = useState<Step>({ kind: 'loading' })
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (secret === '') return
    void (async () => {
      const state = await accountState()
      if (!state.ok) {
        setStep({ kind: 'refused', why: 'failed' })
        return
      }
      if (state.body.account === null) {
        /* Back here after signing in, wherever the sign-in finishes in this browser. */
        document.cookie = returnCookieText(`${window.location.pathname}#${secret}`)
        setStep({ kind: 'signedOut' })
        return
      }
      const preview = await previewClaim(secret)
      if (!preview.ok) {
        setStep({ kind: 'refused', why: refusalOf(preview.code) })
        return
      }
      if (preview.body.state === 'yours') {
        goTo('/app')
        return
      }
      setStep({ kind: 'open', claim: preview.body })
    })()
  }, [secret])

  async function confirm() {
    setBusy(true)
    const answer = await takeClaim(secret)
    if (answer.ok) {
      goTo(answer.body.next)
      return
    }
    setBusy(false)
    setStep({ kind: 'refused', why: refusalOf(answer.code) })
  }

  if (secret === '' || step.kind === 'refused') {
    return (
      <Frame title={<FormattedMessage id="signIn.claim.title" />} testId="sign-in-claim-refused">
        <Notice tone="danger" testId="sign-in-claim-problem">
          <FormattedMessage id={refusalMessage[step.kind === 'refused' ? step.why : 'bad']} />
        </Notice>
        <a href="/entrar" className={buttonClass({ variant: 'secondary', fullWidth: true })}>
          <FormattedMessage id="signIn.title" />
        </a>
      </Frame>
    )
  }
  if (step.kind === 'signedOut') {
    return (
      <Frame title={<FormattedMessage id="signIn.claim.title" />} testId="sign-in-claim-signed-out">
        <p className="text-lg text-text-muted">
          <FormattedMessage id="signIn.claim.signInFirst" />
        </p>
        <a
          href="/entrar"
          className={buttonClass({ fullWidth: true })}
          data-testid="sign-in-claim-enter"
        >
          <FormattedMessage id="signIn.title" />
        </a>
      </Frame>
    )
  }
  if (step.kind === 'loading') {
    return (
      <Frame title={<FormattedMessage id="signIn.claim.title" />} testId="sign-in-claim-loading">
        <div className="h-40 animate-pulse rounded-xl bg-surface" aria-hidden />
      </Frame>
    )
  }
  const { claim } = step
  return (
    <Frame title={<FormattedMessage id="signIn.claim.title" />} testId="sign-in-claim">
      <p className="text-text-muted">
        <FormattedMessage id="signIn.claim.body" />
      </p>
      <div className="rounded-xl border border-border px-4 py-4" data-testid="sign-in-claim-name">
        <p className="text-2xl font-semibold">
          {[claim.firstName, claim.lastName].filter((part) => part !== null).join(' ')}
        </p>
        {claim.nickname === null ? null : <p className="text-text-muted">{claim.nickname}</p>}
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button
          fullWidth
          pending={busy}
          data-testid="sign-in-claim-confirm"
          onClick={() => {
            void confirm()
          }}
        >
          <FormattedMessage id={busy ? 'signIn.claim.busy' : 'signIn.claim.action'} />
        </Button>
        <a href="/app" className={buttonClass({ variant: 'secondary', fullWidth: true })}>
          <FormattedMessage id="signIn.claim.notMe" />
        </a>
      </div>
    </Frame>
  )
}
