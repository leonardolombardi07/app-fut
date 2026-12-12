import { useEffect, useState } from 'react'
import { FormattedMessage } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { useFormat } from '@/lib/format'
import { claimPath, returnCookieText } from '@repo/domain/wire'
import {
  accountState,
  goTo,
  previewClaim,
  takeClaim,
  type ClaimPreview,
} from '../-shared/account-api'
import { Frame, Notice } from '../-shared/frame'
import { SignedInAs } from '../-shared/signed-in-as'
import { forgetSecret, keepSecret, useClaimSecret } from './claim-secret'

type Refusal = 'bad' | 'hasPlayer' | 'taken' | 'minor' | 'limited' | 'failed'

type Step =
  | { kind: 'loading' }
  | { kind: 'signedOut' }
  | { kind: 'open'; claim: ClaimPreview & { state: 'open' }; email: string }
  | { kind: 'refused'; why: Refusal; email?: string }

const refusalMessage = {
  bad: 'signIn.claim.bad',
  hasPlayer: 'signIn.claim.hasPlayer',
  taken: 'signIn.claim.taken',
  minor: 'signIn.claim.minor',
  /* Too many links tried this minute (429): the same link works once the minute is over. */
  limited: 'failure.limited',
  failed: 'signIn.failed',
} as const

function refusalOf(code: string | undefined): Refusal {
  if (code === 'badLink' || code === 'invalid') return 'bad'
  if (code === 'hasPlayer' || code === 'taken' || code === 'minor' || code === 'limited') {
    return code
  }
  return 'failed'
}

/** Come back to this page after a sign-in, with the secret waiting here. */
function waitForSignIn(secret: string): void {
  keepSecret(secret)
  document.cookie = returnCookieText(claimPath, window.location.protocol === 'https:')
}

/**
 * A claim link: `/entrar/vincular#{secret}`, made by an organizer for
 * someone they added, or by the operator. Signed out, the person signs in
 * first and comes back here. Signed in, the page shows whose profile it is
 * and the person confirms: their account becomes that player (`account.ts`).
 * The page names the account that is signed in, with a way to another one.
 * The secret is the fragment, so it reaches no server's log, and it is sent
 * only in a request's body. While the person signs in first it waits in this
 * browser's storage (`claim-secret.ts`), never in a cookie: `return-to`
 * holds only this page's path.
 */
export function Claim() {
  const format = useFormat()
  const secret = useClaimSecret()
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
        waitForSignIn(secret)
        setStep({ kind: 'signedOut' })
        return
      }
      const { email } = state.body.account
      const preview = await previewClaim(secret)
      if (!preview.ok) {
        setStep({ kind: 'refused', why: refusalOf(preview.code), email })
        return
      }
      if (preview.body.state === 'yours') {
        forgetSecret()
        goTo('/app')
        return
      }
      setStep({ kind: 'open', claim: preview.body, email })
    })()
  }, [secret])

  async function confirm() {
    setBusy(true)
    const answer = await takeClaim(secret)
    if (answer.ok) {
      forgetSecret()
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
        {step.kind === 'refused' && step.email !== undefined ? (
          <SignedInAs
            email={step.email}
            beforeLeave={() => {
              waitForSignIn(secret)
            }}
          />
        ) : null}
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
      <SignedInAs
        email={step.email}
        beforeLeave={() => {
          waitForSignIn(secret)
        }}
      />
      <div className="rounded-xl border border-border px-4 py-4" data-testid="sign-in-claim-name">
        <p className="text-2xl font-semibold">
          {[claim.firstName, claim.lastName].filter((part) => part !== null).join(' ')}
        </p>
        {claim.nickname === null ? null : <p className="text-text-muted">{claim.nickname}</p>}
      </div>
      {claim.offer === undefined || claim.offer === null ? null : (
        <div
          className="flex flex-col gap-1 rounded-xl border border-border px-4 py-3"
          data-testid="sign-in-claim-offer"
        >
          <p className="font-semibold">
            <FormattedMessage
              id="link.offer.summary.knows"
              values={{ group: claim.offer.groupName, name: claim.offer.name }}
            />
          </p>
          <p className="text-sm text-text-muted">
            <FormattedMessage id="link.offer.summary.days" values={{ days: claim.offer.days }} />
          </p>
          <p className="text-sm">
            {claim.offer.balance > 0 ? (
              <FormattedMessage
                id="link.offer.summary.owes"
                values={{ amount: format.money(claim.offer.balance) }}
              />
            ) : claim.offer.balance < 0 ? (
              <FormattedMessage
                id="link.offer.summary.credit"
                values={{ amount: format.money(Math.abs(claim.offer.balance)) }}
              />
            ) : (
              <FormattedMessage id="link.offer.summary.settled" />
            )}
          </p>
        </div>
      )}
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
