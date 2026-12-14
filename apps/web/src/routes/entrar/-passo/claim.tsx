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
import { forgetSecret, keepSecret, keptSecret } from './claim-secret'
import { useFragment } from './fragment'

type Refusal = 'bad' | 'hasPlayer' | 'taken' | 'minor' | 'limited' | 'failed'

type Step =
  | { kind: 'loading' }
  | { kind: 'signedOut' }
  | { kind: 'open'; claim: ClaimPreview & { state: 'open' }; email: string }
  | { kind: 'refused'; why: Refusal; email?: string }

const refusalMessage = {
  bad: 'signIn.claim.bad',
  /*
   * No secret at all: the page knows it alone, so saying so tells nobody
   * whether a secret exists. What the server refuses stays one sentence.
   */
  missing: 'signIn.claim.missing',
  hasPlayer: 'signIn.claim.hasPlayer',
  taken: 'signIn.claim.taken',
  minor: 'signIn.claim.minor',
  /* Too many links tried this minute (429): the same link works once the minute is over. */
  limited: 'failure.limited',
  failed: 'signIn.failed',
} as const

/** A refusal of this link or account, not a passing one: the kept secret is done with. */
function settles(why: Refusal): boolean {
  return why !== 'limited' && why !== 'failed'
}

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
 *
 * The link in the address bar always wins (C27.19): a new one pasted into
 * this tab changes only the fragment, and the page starts over with it. The
 * kept secret is read only when the page opens with no fragment, the way
 * back from signing in.
 */
export function Claim() {
  const fragment = useFragment()
  /* Read once, when the page opens: what is kept later is for a later visit. */
  const [kept] = useState(keptSecret)
  /* Not read yet is not "no secret": the page says nothing about the link until it has looked. */
  if (fragment === null) return <Waiting />
  const secret = fragment === '' ? kept : fragment
  return <ClaimFor key={secret} secret={secret} fromAddress={fragment !== ''} />
}

function Waiting() {
  return (
    <Frame title={<FormattedMessage id="signIn.claim.title" />} testId="sign-in-claim-loading">
      <div className="h-40 animate-pulse rounded-xl bg-surface" aria-hidden />
    </Frame>
  )
}

function ClaimFor({ secret, fromAddress }: { secret: string; fromAddress: boolean }) {
  const format = useFormat()
  const [step, setStep] = useState<Step>({ kind: 'loading' })
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (secret === '') return
    /* A newer link in the address replaces this one: its answers no longer count. */
    const replaced = new AbortController()
    function stale(): boolean {
      return replaced.signal.aborted
    }
    /* Whatever an earlier link left waiting gives way to the one in the address. */
    if (fromAddress) forgetSecret()
    void (async () => {
      const state = await accountState()
      if (stale()) return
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
      if (stale()) return
      if (!preview.ok) {
        const why = refusalOf(preview.code)
        if (settles(why)) forgetSecret()
        setStep({ kind: 'refused', why, email })
        return
      }
      if (preview.body.state === 'yours') {
        forgetSecret()
        goTo('/app')
        return
      }
      setStep({ kind: 'open', claim: preview.body, email })
    })()
    return () => {
      replaced.abort()
    }
  }, [secret, fromAddress])

  async function confirm() {
    setBusy(true)
    const answer = await takeClaim(secret)
    if (answer.ok) {
      forgetSecret()
      goTo(answer.body.next)
      return
    }
    setBusy(false)
    const why = refusalOf(answer.code)
    if (settles(why)) forgetSecret()
    setStep({ kind: 'refused', why })
  }

  if (secret === '' || step.kind === 'refused') {
    return (
      <Frame title={<FormattedMessage id="signIn.claim.title" />} testId="sign-in-claim-refused">
        <Notice tone="danger" testId="sign-in-claim-problem">
          <FormattedMessage id={refusalMessage[step.kind === 'refused' ? step.why : 'missing']} />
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
  if (step.kind === 'loading') return <Waiting />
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
