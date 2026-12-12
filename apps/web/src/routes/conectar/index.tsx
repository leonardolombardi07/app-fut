import { createFileRoute, redirect } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { FieldHelp } from '@/components/ui/field'
import { Switch } from '@/components/ui/switch'
import { prototypeEnabled } from '@/lib/data/prototype'
import { pageHead } from '@/lib/head'
import { NotFoundActions } from '@/lib/route-states'
import {
  accountState,
  agentRequest,
  answerAgent,
  goTo,
  type AgentRequest,
} from '../entrar/-shared/account-api'
import { Frame, Notice } from '../entrar/-shared/frame'
import { SignedInAs } from '../entrar/-shared/signed-in-as'
import { noFraming } from '../entrar/-shared/no-framing'

/*
 * Consent for an assistant (an MCP client) that wants to act for the person
 * (docs/backend.md, "Agents"). The API's OAuth provider sends the browser
 * here with a signed copy of the request in the query; the page shows who
 * asks, where the person goes back to, and what it may do, then posts the
 * answer with that query untouched. A person who is not signed in goes
 * through `/conectar/entrar` first. Real API only: the prototype has no
 * provider.
 */
export const Route = createFileRoute('/conectar/')({
  beforeLoad: () => {
    if (prototypeEnabled) throw redirect({ to: '/app' })
  },
  head: () => pageHead({ title: 'meta.agents.consent.title', hidden: true, card: 'plain' }),
  headers: noFraming,
  ssr: false,
  component: Consent,
})

/** The scopes a person can grant, in the order the page lists them. */
const grantable = ['read', 'write', 'sensitive'] as const
type Grantable = (typeof grantable)[number]

type Loaded =
  | { kind: 'loading' }
  | { kind: 'invalid' }
  | { kind: 'failed' }
  | { kind: 'minor' }
  | { kind: 'ready'; request: AgentRequest; email: string; asked: string[] }

/** The request as the provider signed it: passed back exactly, never rebuilt. */
function signedQuery(): string {
  return window.location.search.slice(1)
}

function Consent() {
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'loading' })
  useEffect(() => {
    let live = true
    const query = new URLSearchParams(signedQuery())
    const clientId = query.get('client_id')
    const redirectUri = query.get('redirect_uri')
    if (clientId === null || redirectUri === null) {
      setLoaded({ kind: 'invalid' })
      return
    }
    void Promise.all([agentRequest(clientId, redirectUri), accountState()]).then(
      ([request, state]) => {
        if (!live) return
        if (!request.ok) {
          setLoaded({
            kind: request.status === 404 || request.status === 400 ? 'invalid' : 'failed',
          })
          return
        }
        const { refusal } = request.body
        if (refusal === 'signedOut' || refusal === 'noPlayer') {
          /* Signs in (or finishes signing up), then the request is asked again. */
          goTo(`/conectar/entrar?${signedQuery()}`)
          return
        }
        if (refusal === 'minor') {
          setLoaded({ kind: 'minor' })
          return
        }
        const email = state.ok ? (state.body.account?.email ?? '') : ''
        const asked = (query.get('scope') ?? '').split(' ').filter(Boolean)
        setLoaded({ kind: 'ready', request: request.body, email, asked })
      },
    )
    return () => {
      live = false
    }
  }, [])

  if (loaded.kind === 'loading') {
    return (
      <Frame title={<FormattedMessage id="agents.consent.title" />} testId="agent-consent-loading">
        <div className="h-64 animate-pulse rounded-xl bg-surface" aria-hidden />
      </Frame>
    )
  }
  if (loaded.kind === 'ready') {
    return <Ready request={loaded.request} email={loaded.email} asked={loaded.asked} />
  }
  const message = {
    invalid: 'agents.consent.invalid',
    failed: 'agents.consent.failed',
    minor: 'agents.consent.minor',
  } as const
  return (
    <Frame
      title={<FormattedMessage id="agents.consent.title" />}
      testId={`agent-consent-${loaded.kind}`}
    >
      <Notice tone={loaded.kind === 'failed' ? 'danger' : 'muted'}>
        <FormattedMessage id={message[loaded.kind]} />
      </Notice>
      {/* A link that is no request (any more) is a page not found: the start, and back. */}
      {loaded.kind === 'invalid' ? (
        <NotFoundActions home="/app" />
      ) : (
        <a href="/app" className={buttonClass({ variant: 'secondary', fullWidth: true })}>
          <FormattedMessage id="agents.consent.back" />
        </a>
      )}
    </Frame>
  )
}

function Ready({
  request,
  email,
  asked,
}: {
  request: AgentRequest
  email: string
  asked: string[]
}) {
  const intl = useIntl()
  const scopes = grantable.filter((scope) => asked.includes(scope))
  /* A request with no scope of ours gets the provider's default: say so honestly by listing reading. */
  const shown: Grantable[] = scopes.length === 0 ? ['read'] : scopes
  const offline = asked.includes('offline_access')
  /*
   * A step-up: the person already let this assistant in, and it now asks for
   * more (usually because a call needed it; the page cannot know). Everything
   * asked starts on, so Allow grants what was asked and the call is not
   * challenged again; the page says so, and each switch can be turned off.
   */
  const stepUp =
    request.granted.length > 0 && shown.some((scope) => !request.granted.includes(scope))
  const [granted, setGranted] = useState<ReadonlySet<Grantable>>(
    /* Otherwise money, trust and deleting start off: the person turns them on (the conservative choice). */
    () => new Set(stepUp ? shown : shown.filter((scope) => scope !== 'sensitive')),
  )
  const [busy, setBusy] = useState<'allow' | 'refuse' | undefined>(undefined)
  const [failed, setFailed] = useState(false)

  async function answer(accept: boolean) {
    setBusy(accept ? 'allow' : 'refuse')
    setFailed(false)
    const chosen = [
      ...grantable.filter((scope) => granted.has(scope)),
      ...(offline ? ['offline_access'] : []),
    ]
    const result = await answerAgent({
      accept,
      scope: accept && scopes.length > 0 ? chosen.join(' ') : undefined,
      query: signedQuery(),
    })
    if (result.ok) {
      /* Back to the assistant: an address it registered, checked by the provider. */
      window.location.assign(result.body.url)
      return
    }
    setBusy(undefined)
    setFailed(true)
  }

  const name =
    request.name === '' ? intl.formatMessage({ id: 'agents.consent.unnamed' }) : request.name
  const canTitle = intl.formatMessage({ id: 'agents.consent.can' })
  return (
    <Frame title={<FormattedMessage id="agents.consent.title" />} testId="agent-consent">
      <div className="flex flex-col gap-2">
        <p className="text-lg" data-testid="agent-consent-asking">
          <FormattedMessage
            id="agents.consent.asking"
            values={{ name: <strong className="break-words">{name}</strong> }}
          />
        </p>
        {request.verifiedHost === null ? (
          <p
            className="flex items-center gap-1 text-text-muted"
            data-testid="agent-consent-unverified"
          >
            <FormattedMessage id="agents.consent.unverified" />
            <FieldHelp
              label={intl.formatMessage({ id: 'agents.consent.unverified' })}
              help={intl.formatMessage({ id: 'agents.consent.unverifiedHelp' })}
            />
          </p>
        ) : (
          <p className="text-text-muted" data-testid="agent-consent-verified">
            <FormattedMessage
              id="agents.consent.verified"
              values={{
                host: <strong className="break-all text-text">{request.verifiedHost}</strong>,
              }}
            />
          </p>
        )}
        <p className="text-text-muted">
          <FormattedMessage
            id="agents.consent.returnTo"
            values={{ host: <strong className="break-all text-text">{request.returnHost}</strong> }}
          />
        </p>
      </div>
      {email === '' ? null : <SignedInAs email={email} />}
      {stepUp ? (
        <Notice tone="muted" testId="agent-consent-step-up">
          <FormattedMessage id="agents.consent.stepUp" />
        </Notice>
      ) : null}
      <section className="flex flex-col gap-3" aria-label={canTitle}>
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">{canTitle}</h2>
          <p className="text-text-muted">
            <FormattedMessage id="agents.consent.as" />
          </p>
        </div>
        <ul className="flex flex-col gap-3 rounded-xl border border-border p-4">
          {shown.map((scope) => (
            <li
              key={scope}
              data-testid={`agent-consent-scope-${scope}`}
              className="flex flex-col gap-2"
            >
              {scope === 'read' ? (
                /* Reading is what every grant has: no switch to turn it off. */
                <span className="flex min-h-11 items-center gap-1 font-semibold">
                  {intl.formatMessage({ id: 'agents.scope.read' })}
                  <FieldHelp
                    label={intl.formatMessage({ id: 'agents.scope.read' })}
                    help={intl.formatMessage({ id: 'agents.scope.readHelp' })}
                  />
                </span>
              ) : (
                <Switch
                  label={intl.formatMessage({ id: `agents.scope.${scope}` })}
                  help={intl.formatMessage({ id: `agents.scope.${scope}Help` })}
                  {...(scope === 'sensitive'
                    ? { description: intl.formatMessage({ id: 'agents.scope.sensitiveWarning' }) }
                    : {})}
                  checked={granted.has(scope)}
                  onCheckedChange={(checked) => {
                    const next = new Set(granted)
                    if (checked) next.add(scope)
                    else next.delete(scope)
                    setGranted(next)
                  }}
                />
              )}
            </li>
          ))}
          {offline ? (
            <li
              data-testid="agent-consent-scope-offline"
              className="flex min-h-11 items-center gap-1 font-semibold"
            >
              {intl.formatMessage({ id: 'agents.scope.offline' })}
              <FieldHelp
                label={intl.formatMessage({ id: 'agents.scope.offline' })}
                help={intl.formatMessage({ id: 'agents.scope.offlineHelp' })}
              />
            </li>
          ) : null}
        </ul>
      </section>
      {failed ? (
        <Notice tone="danger" testId="agent-consent-problem">
          <FormattedMessage id="agents.consent.failed" />
        </Notice>
      ) : null}
      <div className="flex flex-col gap-3 sm:flex-row-reverse">
        <Button
          fullWidth
          pending={busy === 'allow'}
          disabled={busy !== undefined}
          data-testid="agent-consent-allow"
          onClick={() => {
            void answer(true)
          }}
        >
          <FormattedMessage id="agents.consent.allow" />
        </Button>
        <Button
          variant="secondary"
          fullWidth
          pending={busy === 'refuse'}
          disabled={busy !== undefined}
          data-testid="agent-consent-refuse"
          onClick={() => {
            void answer(false)
          }}
        >
          <FormattedMessage id="agents.consent.refuse" />
        </Button>
      </div>
    </Frame>
  )
}
