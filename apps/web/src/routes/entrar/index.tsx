import { createFileRoute, redirect } from '@tanstack/react-router'
import { useEffect, useState, type SubmitEvent } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import { cookieValue, landingPath, returnCookie, returnPath } from '@repo/domain/wire'
import { prototypeEnabled } from '@/lib/data/prototype'
import { pageHead } from '@/lib/head'
import {
  accountState,
  askForLink,
  goTo,
  providerStart,
  type AccountState,
  type Ways,
} from './-shared/account-api'
import { Frame, Notice } from './-shared/frame'
import { SignInSearch } from './-shared/search'
import { Agents } from './-index/agents'
import { Sessions } from './-index/sessions'
import { noFraming } from './-shared/no-framing'

/*
 * Signing in (a build with the real API). An email address gets a link;
 * each configured provider gets a button, drawn from what the server says is
 * configured (`signInWays`), so a provider added there appears here with no
 * change. Signed in, the page lists the devices and signs out. The prototype
 * has its personas and never shows any of this.
 */
export const Route = createFileRoute('/entrar/')({
  validateSearch: SignInSearch,
  beforeLoad: () => {
    if (prototypeEnabled) throw redirect({ to: '/app' })
  },
  head: () => pageHead({ title: 'meta.signIn.title', hidden: true, card: 'plain' }),
  headers: noFraming,
  ssr: false,
  component: SignIn,
})

/** Where this tab last went back to, and when: a page that turns it away again is not tried twice. */
const returnedKey = 'entrar-returned'
const retryAfterMs = 60_000

/**
 * The place this browser was going before it was sent here, when it should
 * go there now: signed in already (another tab finished, or a page lost its
 * session for a moment), the landing takes it on. Not again within a minute
 * for the same place, or a page that keeps refusing would send it round forever.
 */
function placeToReturn(): string | undefined {
  const place = returnPath(cookieValue(document.cookie, returnCookie))
  if (place === undefined) return undefined
  try {
    const last: unknown = JSON.parse(window.sessionStorage.getItem(returnedKey) ?? 'null')
    if (
      typeof last === 'object' &&
      last !== null &&
      'place' in last &&
      'at' in last &&
      last.place === place &&
      typeof last.at === 'number' &&
      Date.now() - last.at < retryAfterMs
    ) {
      return undefined
    }
  } catch {
    /* Nothing readable was kept: go. */
  }
  return place
}

function noteReturn(place: string): void {
  try {
    window.sessionStorage.setItem(returnedKey, JSON.stringify({ place, at: Date.now() }))
  } catch {
    /* Storage refused: the minute's guard is lost, the way back still works. */
  }
}

type Loaded = { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; state: AccountState }

function SignIn() {
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'loading' })
  useEffect(() => {
    let live = true
    void accountState().then((answer) => {
      if (!live) return
      setLoaded(answer.ok ? { kind: 'ready', state: answer.body } : { kind: 'failed' })
    })
    return () => {
      live = false
    }
  }, [])
  const account = loaded.kind === 'ready' ? loaded.state.account : null
  /* Signed in with a place to go back to: the landing sends it there (and forgets the place). */
  const returning = account !== null && account.playerId !== null ? placeToReturn() : undefined
  useEffect(() => {
    if (account === null) return
    /* An account with no player yet goes on to say its name. */
    if (account.playerId === null) {
      goTo('/entrar/perfil')
      return
    }
    if (returning === undefined) return
    noteReturn(returning)
    goTo(landingPath)
  }, [account, returning])

  if (
    loaded.kind === 'loading' ||
    (account !== null && account.playerId === null) ||
    returning !== undefined
  ) {
    return (
      <Frame title={<FormattedMessage id="signIn.title" />} testId="sign-in-loading">
        <div className="h-40 animate-pulse rounded-xl bg-surface" aria-hidden />
      </Frame>
    )
  }
  if (loaded.kind === 'failed') {
    return (
      <Frame title={<FormattedMessage id="signIn.title" />} testId="sign-in-failed">
        <Notice tone="danger">
          <FormattedMessage id="signIn.failed" />
        </Notice>
      </Frame>
    )
  }
  if (account !== null) return <SignedIn />
  return <SignedOut ways={loaded.state.ways} />
}

function SignedIn() {
  return (
    <Frame title={<FormattedMessage id="signIn.title" />} testId="sign-in-session">
      <p className="text-lg text-text-muted">
        <FormattedMessage id="signIn.signedIn" />
      </p>
      <div className="flex flex-col gap-3 sm:flex-row">
        {/* Full page loads: the app reads the cookies again. */}
        <a href="/app" data-testid="sign-in-open" className={buttonClass({ fullWidth: true })}>
          <FormattedMessage id="signIn.open" />
        </a>
        <a
          href="/sair"
          data-testid="sign-in-leave"
          className={buttonClass({ variant: 'secondary', fullWidth: true })}
        >
          <FormattedMessage id="signIn.leave" />
        </a>
      </div>
      <Sessions />
      <Agents />
    </Frame>
  )
}

const errorMessage = {
  link: 'signIn.error.link',
  conta: 'signIn.error.provider',
  sessao: 'signIn.error.session',
} as const

/** What the page says it offers: only the ways the server offers (`signInWays`). */
function descriptionOf(ways: Ways) {
  if (ways.providers.length === 0) return 'signIn.description.email'
  return ways.email ? 'signIn.description.both' : 'signIn.description.accounts'
}

/** How long before another link may be asked for the same address. */
const againAfter = 60

function SignedOut({ ways }: { ways: Ways }) {
  const intl = useIntl()
  const { erro } = Route.useSearch()
  const [email, setEmail] = useState('')
  const [sentTo, setSentTo] = useState<string | undefined>(undefined)
  const [problem, setProblem] = useState<'invalid' | 'limited' | 'failed' | undefined>(undefined)
  const [busy, setBusy] = useState<string | undefined>(undefined)

  if (!ways.email && ways.providers.length === 0) {
    return (
      <Frame title={<FormattedMessage id="signIn.title" />} testId="sign-in-unavailable">
        <Notice>
          <FormattedMessage id="signIn.unavailable" />
        </Notice>
      </Frame>
    )
  }

  async function send(address: string) {
    setBusy('email')
    setProblem(undefined)
    const answer = await askForLink(address)
    setBusy(undefined)
    if (answer.ok) {
      setSentTo(address)
      return
    }
    setProblem(answer.status === 400 ? 'invalid' : answer.status === 429 ? 'limited' : 'failed')
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const address = email.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setProblem('invalid')
      return
    }
    void send(address)
  }

  async function startProvider(id: string) {
    setBusy(id)
    setProblem(undefined)
    const answer = await providerStart(id)
    if (answer.ok) {
      window.location.assign(answer.body.url)
      return
    }
    setBusy(undefined)
    setProblem(answer.status === 429 ? 'limited' : 'failed')
  }

  if (sentTo !== undefined) {
    return (
      <Sent
        email={sentTo}
        onAgain={() => send(sentTo)}
        onOther={() => {
          setSentTo(undefined)
        }}
        busy={busy === 'email'}
        limited={problem === 'limited'}
      />
    )
  }

  return (
    <Frame title={<FormattedMessage id="signIn.title" />} testId="sign-in">
      <p className="text-lg text-text-muted">
        <FormattedMessage id={descriptionOf(ways)} />
      </p>
      {erro === undefined ? null : (
        <Notice tone="danger" testId="sign-in-error">
          <FormattedMessage
            id={errorMessage[erro]}
            values={{ again: ways.email ? 'email' : 'other' }}
          />
        </Notice>
      )}
      {ways.email ? (
        <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
          <TextField
            label={intl.formatMessage({ id: 'signIn.email.label' })}
            help={intl.formatMessage({ id: 'signIn.email.help' })}
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value)
            }}
            {...(problem === 'invalid'
              ? { error: intl.formatMessage({ id: 'signIn.email.invalid' }) }
              : {})}
            data-testid="sign-in-email"
          />
          <Button type="submit" fullWidth pending={busy === 'email'} data-testid="sign-in-send">
            <FormattedMessage
              id={busy === 'email' ? 'signIn.email.sending' : 'signIn.email.send'}
            />
          </Button>
        </form>
      ) : null}
      {ways.email && ways.providers.length > 0 ? (
        <div className="flex items-center gap-3 text-sm text-text-muted" aria-hidden>
          <span className="h-px flex-1 bg-border" />
          <FormattedMessage id="signIn.or" />
          <span className="h-px flex-1 bg-border" />
        </div>
      ) : null}
      {ways.providers.length > 0 ? (
        <ul className="flex flex-col gap-3" data-testid="sign-in-providers">
          {ways.providers.map((provider) => (
            <li key={provider.id}>
              <Button
                variant="secondary"
                fullWidth
                pending={busy === provider.id}
                disabled={busy !== undefined}
                data-testid={`sign-in-provider-${provider.id}`}
                onClick={() => {
                  void startProvider(provider.id)
                }}
              >
                <FormattedMessage id="signIn.provider" values={{ name: provider.name }} />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {problem === 'limited' || problem === 'failed' ? (
        <Notice tone="danger" testId="sign-in-problem">
          <FormattedMessage id={problem === 'limited' ? 'signIn.limited' : 'signIn.failed'} />
        </Notice>
      ) : null}
    </Frame>
  )
}

function Sent({
  email,
  onAgain,
  onOther,
  busy,
  limited,
}: {
  email: string
  onAgain: () => Promise<void>
  onOther: () => void
  busy: boolean
  limited: boolean
}) {
  const [wait, setWait] = useState(againAfter)
  useEffect(() => {
    if (wait <= 0) return
    const timer = setTimeout(() => {
      setWait(wait - 1)
    }, 1000)
    return () => {
      clearTimeout(timer)
    }
  }, [wait])
  return (
    <Frame title={<FormattedMessage id="signIn.sent.title" />} testId="sign-in-sent">
      <p className="text-lg" aria-live="polite">
        <FormattedMessage
          id="signIn.sent.body"
          values={{ email: <strong className="break-all">{email}</strong> }}
        />
      </p>
      <p className="text-text-muted">
        <FormattedMessage id="signIn.sent.spam" />
      </p>
      {limited ? (
        <Notice tone="danger">
          <FormattedMessage id="signIn.limited" />
        </Notice>
      ) : null}
      <div className="flex flex-col gap-3">
        <Button
          variant="secondary"
          fullWidth
          disabled={wait > 0}
          pending={busy}
          data-testid="sign-in-again"
          onClick={() => {
            setWait(againAfter)
            void onAgain()
          }}
        >
          {wait > 0 ? (
            <FormattedMessage id="signIn.sent.wait" values={{ seconds: wait }} />
          ) : (
            <FormattedMessage id="signIn.sent.again" />
          )}
        </Button>
        <Button variant="ghost" fullWidth data-testid="sign-in-other" onClick={onOther}>
          <FormattedMessage id="signIn.sent.other" />
        </Button>
      </div>
    </Frame>
  )
}
