import { useEffect, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { useFormat } from '@/lib/format'
import { erasurePath, returnCookieText } from '@repo/domain/wire'
import {
  accountState,
  askErasure,
  askForLink,
  erasureState,
  providerStart,
  type ErasureState,
  type Ways,
} from '../-shared/account-api'
import { Frame, Notice } from '../-shared/frame'
import { SignedInAs } from '../-shared/signed-in-as'

/*
 * Asking to have one's data erased (C27.14; the owner's decision 65). Money
 * and trust: the calm register, nothing playful. The page says what leaves,
 * what stays with each group (its name for them, the balance), the media,
 * the day it runs from and that signing in before it cancels. Asking needs a
 * sign-in in the last ten minutes: past that, "Entrar de novo" signs in
 * again by the same ways `/entrar` offers and comes back here
 * (`erasurePath` is a page `return-to` may name). The only organizer of a
 * group hands it over or deletes it first. `?cancelado=1`: signing in just
 * cancelled a request, said once, here.
 */

type Step =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'signedOut' }
  | { kind: 'cancelled' }
  | { kind: 'ready'; state: ErasureState; email: string; ways: Ways; problem?: 'stale' | 'failed' }
  | { kind: 'sent'; email: string }
  | { kind: 'done'; dueAt: string }

function cancelledNow(): boolean {
  return new URLSearchParams(window.location.search).get('cancelado') === '1'
}

/** After signing in again, back to this page. */
function comeBackHere(): void {
  document.cookie = returnCookieText(erasurePath, window.location.protocol === 'https:')
}

export function Erasure() {
  const [step, setStep] = useState<Step>(() =>
    cancelledNow() ? { kind: 'cancelled' } : { kind: 'loading' },
  )

  async function load(problem?: 'stale' | 'failed') {
    const account = await accountState()
    if (!account.ok) {
      setStep({ kind: 'failed' })
      return
    }
    if (account.body.account === null) {
      comeBackHere()
      setStep({ kind: 'signedOut' })
      return
    }
    const state = await erasureState()
    if (!state.ok) {
      setStep({ kind: 'failed' })
      return
    }
    setStep({
      kind: 'ready',
      state: state.body,
      email: account.body.account.email,
      ways: account.body.ways,
      ...(problem === undefined ? {} : { problem }),
    })
  }

  useEffect(() => {
    if (step.kind === 'loading') void load()
  }, [step.kind])

  if (step.kind === 'cancelled') return <Cancelled />
  if (step.kind === 'loading') {
    return (
      <Frame title={<FormattedMessage id="signIn.erasure.title" />} testId="erasure-loading">
        <div className="h-40 animate-pulse rounded-xl bg-surface" aria-hidden />
      </Frame>
    )
  }
  if (step.kind === 'failed') {
    return (
      <Frame title={<FormattedMessage id="signIn.erasure.title" />} testId="erasure-failed">
        <Notice tone="danger">
          <FormattedMessage id="signIn.failed" />
        </Notice>
      </Frame>
    )
  }
  if (step.kind === 'signedOut') {
    return (
      <Frame title={<FormattedMessage id="signIn.erasure.title" />} testId="erasure-signed-out">
        <p className="text-lg text-text-muted">
          <FormattedMessage id="signIn.erasure.signedOut" />
        </p>
        <a href="/entrar" className={buttonClass({ fullWidth: true })} data-testid="erasure-enter">
          <FormattedMessage id="signIn.title" />
        </a>
      </Frame>
    )
  }
  if (step.kind === 'sent') {
    return (
      <Frame title={<FormattedMessage id="signIn.erasure.title" />} testId="erasure-sent">
        <Notice>
          <FormattedMessage id="signIn.erasure.fresh.sent" values={{ email: step.email }} />
        </Notice>
      </Frame>
    )
  }
  if (step.kind === 'done') return <Done dueAt={step.dueAt} />
  if (!step.state.offered) return <ByContact />
  return (
    <Ready
      step={step}
      onSent={(email) => {
        setStep({ kind: 'sent', email })
      }}
      onDone={(dueAt) => {
        setStep({ kind: 'done', dueAt })
      }}
      onRefused={(problem) => {
        void load(problem)
      }}
    />
  )
}

function Ready({
  step,
  onSent,
  onDone,
  onRefused,
}: {
  step: Extract<Step, { kind: 'ready' }>
  onSent: (email: string) => void
  onDone: (dueAt: string) => void
  onRefused: (problem: 'stale' | 'failed') => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState<string | undefined>(undefined)
  const { state, ways } = step
  const date = format.day(state.dueAt)

  async function signInAgain(provider: string | null) {
    setBusy(provider ?? 'email')
    comeBackHere()
    if (provider === null) {
      const sent = await askForLink(step.email)
      setBusy(undefined)
      if (sent.ok) onSent(step.email)
      else onRefused('failed')
      return
    }
    const started = await providerStart(provider)
    if (started.ok) {
      window.location.assign(started.body.url)
      return
    }
    setBusy(undefined)
    onRefused('failed')
  }

  async function confirm(): Promise<void> {
    const asked = await askErasure()
    if (asked.ok) {
      onDone(asked.body.dueAt)
      return
    }
    onRefused(asked.code === 'stale' ? 'stale' : 'failed')
  }

  return (
    <Frame title={<FormattedMessage id="signIn.erasure.title" />} testId="erasure">
      <p className="text-lg text-text-muted">
        <FormattedMessage id="signIn.erasure.intro" />
      </p>
      {/* Whose data: a browser someone else left signed in must not be the one erased. */}
      <SignedInAs email={step.email} beforeLeave={comeBackHere} />
      {step.problem === undefined ? null : (
        <Notice tone="danger" testId="erasure-problem">
          <FormattedMessage
            id={step.problem === 'stale' ? 'signIn.erasure.stale' : 'signIn.failed'}
          />
        </Notice>
      )}
      <section className="flex flex-col gap-2" data-testid="erasure-leaves">
        <h2 className="text-lg font-semibold">
          <FormattedMessage id="signIn.erasure.leaves.title" />
        </h2>
        <p className="text-text-muted">
          <FormattedMessage id="signIn.erasure.leaves.body" />
        </p>
      </section>
      <section className="flex flex-col gap-3" data-testid="erasure-stays">
        <h2 className="text-lg font-semibold">
          <FormattedMessage id="signIn.erasure.stays.title" />
        </h2>
        <p className="text-text-muted">
          <FormattedMessage id="signIn.erasure.stays.body" />
        </p>
        {state.stays.length === 0 ? (
          <p className="text-text-muted">
            <FormattedMessage id="signIn.erasure.stays.none" />
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {state.stays.map((group) => (
              <li
                key={group.groupId}
                className="flex flex-col gap-1 rounded-xl border border-border px-4 py-3"
                data-testid="erasure-stays-group"
              >
                <p className="font-semibold">
                  <FormattedMessage
                    id="signIn.erasure.stays.group"
                    values={{ group: group.groupName, name: group.name }}
                  />
                </p>
                <p className="text-sm text-text-muted">
                  <FormattedMessage id="link.offer.summary.days" values={{ days: group.days }} />
                </p>
                <p className="text-sm">
                  {group.balance > 0 ? (
                    <FormattedMessage
                      id="signIn.erasure.stays.owes"
                      values={{ amount: format.money(group.balance) }}
                    />
                  ) : group.balance < 0 ? (
                    <FormattedMessage
                      id="signIn.erasure.stays.credit"
                      values={{ amount: format.money(Math.abs(group.balance)) }}
                    />
                  ) : (
                    <FormattedMessage id="link.offer.summary.settled" />
                  )}
                </p>
              </li>
            ))}
          </ul>
        )}
        <p className="text-text-muted">
          <FormattedMessage id="signIn.erasure.media" />
        </p>
      </section>
      <section className="flex flex-col gap-2" data-testid="erasure-when">
        <h2 className="text-lg font-semibold">
          <FormattedMessage id="signIn.erasure.when.title" />
        </h2>
        <p className="text-text-muted">
          <FormattedMessage id="signIn.erasure.when.body" values={{ date }} />
        </p>
        <p className="text-text-muted">
          <FormattedMessage id="signIn.erasure.copies" />
        </p>
      </section>
      {state.alone.length > 0 ? (
        <section className="flex flex-col gap-3" data-testid="erasure-alone">
          <Notice tone="danger">
            <FormattedMessage id="signIn.erasure.alone.body" />
          </Notice>
          <h2 className="text-lg font-semibold">
            <FormattedMessage id="signIn.erasure.alone.title" />
          </h2>
          <ul className="flex flex-col gap-2">
            {state.alone.map((group) => (
              <li key={group.groupId}>
                <a
                  href={`/app/grupo/${encodeURIComponent(group.groupId)}/jogadores`}
                  className={buttonClass({ variant: 'secondary', fullWidth: true })}
                  data-testid="erasure-alone-group"
                >
                  <FormattedMessage
                    id="signIn.erasure.alone.open"
                    values={{ group: group.groupName }}
                  />
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : !state.fresh ? (
        <section className="flex flex-col gap-3" data-testid="erasure-fresh">
          <Notice>
            <FormattedMessage id="signIn.erasure.fresh.body" />
          </Notice>
          {ways.providers.map((provider) => (
            <Button
              key={provider.id}
              variant="secondary"
              fullWidth
              pending={busy === provider.id}
              disabled={busy !== undefined}
              data-testid={`erasure-again-${provider.id}`}
              onClick={() => {
                void signInAgain(provider.id)
              }}
            >
              <FormattedMessage id="signIn.provider" values={{ name: provider.name }} />
            </Button>
          ))}
          {ways.email ? (
            <Button
              variant="secondary"
              fullWidth
              pending={busy === 'email'}
              disabled={busy !== undefined}
              data-testid="erasure-again-email"
              onClick={() => {
                void signInAgain(null)
              }}
            >
              <FormattedMessage id="signIn.erasure.fresh.again" />
            </Button>
          ) : null}
        </section>
      ) : (
        <Button
          variant="danger"
          fullWidth
          data-testid="erasure-confirm"
          onClick={() => {
            setAsking(true)
          }}
        >
          <FormattedMessage id="signIn.erasure.confirm" />
        </Button>
      )}
      <a
        href="/app"
        className={buttonClass({ variant: 'ghost', fullWidth: true })}
        data-testid="erasure-keep"
      >
        <FormattedMessage id="signIn.erasure.keep" />
      </a>
      <Ask
        open={asking}
        date={date}
        onOpenChange={setAsking}
        onConfirm={confirm}
        closeLabel={intl.formatMessage({ id: 'common.close' })}
      />
    </Frame>
  )
}

/** The last question: a short one, answered by its footer alone. */
function Ask({
  open,
  date,
  onOpenChange,
  onConfirm,
  closeLabel,
}: {
  open: boolean
  date: string
  onOpenChange: (open: boolean) => void
  onConfirm: () => Promise<void>
  closeLabel: string
}) {
  const intl = useIntl()
  const [busy, setBusy] = useState(false)
  return (
    <Sheet
      labels={{ close: closeLabel }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'signIn.erasure.ask.title' })}
      description={intl.formatMessage({ id: 'signIn.erasure.ask.body' }, { date })}
      testId="erasure-ask"
      footer={
        <div className="flex flex-col gap-2">
          <Button
            variant="danger"
            fullWidth
            pending={busy}
            data-testid="erasure-ask-yes"
            onClick={() => {
              setBusy(true)
              void onConfirm().then(() => {
                setBusy(false)
                onOpenChange(false)
              })
            }}
          >
            <FormattedMessage id={busy ? 'signIn.erasure.busy' : 'signIn.erasure.ask.yes'} />
          </Button>
          <Button
            variant="ghost"
            fullWidth
            data-testid="erasure-ask-no"
            onClick={() => {
              onOpenChange(false)
            }}
          >
            <FormattedMessage id="signIn.erasure.ask.no" />
          </Button>
        </div>
      }
    />
  )
}

/**
 * Until the app can carry a request out (the day-8 job is on), it does not
 * take one: the privacy contact does, as the policy says.
 */
function ByContact() {
  return (
    <Frame title={<FormattedMessage id="signIn.erasure.title" />} testId="erasure-by-contact">
      <p className="text-lg text-text-muted">
        <FormattedMessage id="signIn.erasure.byContact" />
      </p>
      <a
        href="/privacidade#seus-direitos"
        className={buttonClass({ variant: 'secondary', fullWidth: true })}
        data-testid="erasure-by-contact-open"
      >
        <FormattedMessage id="signIn.erasure.byContact.open" />
      </a>
      <a href="/app" className={buttonClass({ variant: 'ghost', fullWidth: true })}>
        <FormattedMessage id="signIn.erasure.keep" />
      </a>
    </Frame>
  )
}

function Done({ dueAt }: { dueAt: string }) {
  const format = useFormat()
  return (
    <Frame title={<FormattedMessage id="signIn.erasure.done.title" />} testId="erasure-done">
      <p className="text-lg text-text-muted" data-testid="erasure-done-body">
        <FormattedMessage id="signIn.erasure.done.body" values={{ date: format.day(dueAt) }} />
      </p>
      <a href="/" className={buttonClass({ variant: 'secondary', fullWidth: true })}>
        <FormattedMessage id="signIn.erasure.done.home" />
      </a>
    </Frame>
  )
}

function Cancelled() {
  return (
    <Frame
      title={<FormattedMessage id="signIn.erasure.cancelled.title" />}
      testId="erasure-cancelled"
    >
      <p className="text-lg text-text-muted">
        <FormattedMessage id="signIn.erasure.cancelled.body" />
      </p>
      <a
        href="/app"
        className={buttonClass({ fullWidth: true })}
        data-testid="erasure-cancelled-open"
      >
        <FormattedMessage id="signIn.erasure.cancelled.open" />
      </a>
    </Frame>
  )
}
