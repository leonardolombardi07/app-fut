import { InviteId, PlayerId, SessionId, displayName, type QueryResult } from '@repo/domain'
import { cookieValue, returnCookieText, returnPath, viewerCookie } from '@repo/domain/wire'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState, useSyncExternalStore } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { TextField } from '@/components/ui/field'
import { Meter } from '@/components/ui/meter'
import { Switch } from '@/components/ui/switch'
import {
  answerSession,
  claimProfile,
  DataGate,
  joinByInvite,
  prototypeEnabled,
  useInviteView,
  useVenues,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { pageHead } from '@/lib/head'

/* No account. Outsiders see this session only: no profiles, no group history, no ledger. */
export const Route = createFileRoute('/i/$inviteId/')({
  ssr: false,
  params: { parse: (raw) => ({ inviteId: InviteId.parse(raw.inviteId) }) },
  head: ({ params }) =>
    pageHead({
      title: 'meta.invite.title',
      description: 'meta.invite.description',
      path: `/i/${params.inviteId}`,
      hidden: true,
    }),
  component: GatedInvite,
})

function GatedInvite() {
  return (
    <DataGate>
      <InviteScreen />
    </DataGate>
  )
}

type OpenView = Extract<QueryResult<'invite'>, { state: 'open' }>
type InviteSession = NonNullable<OpenView['session']>
type RosterPlace = NonNullable<InviteSession['you']> | { status: 'unanswered' }

/**
 * Who joined through this link from this browser, and what they answered:
 * the invite tells nobody whose answer is whose, so the page keeps its own.
 */
const Joined = z.object({
  playerId: PlayerId,
  /** The pelada they answered: what is remembered says nothing of any other day. */
  sessionId: SessionId.optional(),
  name: z.string(),
  answer: z.enum(['in', 'out']),
  /** Their place when they answered, if they had to wait. */
  waiting: z.number().int().positive().optional(),
  /** Joined without confirming a phone: they can still claim the profile. */
  guest: z.boolean(),
})
type Joined = z.infer<typeof Joined>

/** Remembered by this browser only. */
function useJoined(inviteId: InviteId) {
  const key = `mock:joined:${inviteId}`
  const [joined, setJoined] = useState<Joined | undefined>(() => {
    const stored = window.localStorage.getItem(key)
    if (stored === null) return undefined
    try {
      const parsed = Joined.safeParse(JSON.parse(stored))
      return parsed.success ? parsed.data : undefined
    } catch {
      return undefined
    }
  })
  function remember(next: Joined) {
    window.localStorage.setItem(key, JSON.stringify(next))
    setJoined(next)
  }
  return [joined, remember] as const
}

/* A cookie changes only by loading a page, so there is nothing to listen to. */
function never(): () => void {
  return function unsubscribe() {
    /* Nothing was subscribed to. */
  }
}

function hasSession(): boolean {
  return cookieValue(document.cookie, viewerCookie) !== undefined
}

/**
 * Where sign-in is real no code is ever sent, so an invite that asks for a
 * phone asks for an account: sign in, then come back to this link.
 */
function SignInToJoin({ inviteId }: { inviteId: InviteId }) {
  const navigate = useNavigate()
  return (
    <Card className="flex flex-col gap-3" data-testid="invite-sign-in">
      <div>
        <h2 className="text-xl font-semibold">
          <FormattedMessage id="invite.account.title" />
        </h2>
        <p className="text-sm text-text-muted">
          <FormattedMessage id="invite.account.description" />
        </p>
      </div>
      <Button
        fullWidth
        size="court"
        onClick={() => {
          const path = returnPath(`/i/${inviteId}`)
          if (path !== undefined) {
            document.cookie = returnCookieText(path, window.location.protocol === 'https:')
          }
          void navigate({ to: '/entrar' })
        }}
      >
        <FormattedMessage id="invite.account.action" />
      </Button>
    </Card>
  )
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 px-5 py-8 md:max-w-xl md:justify-center">
      {children}
      <p className="mt-auto pt-6 text-center text-xs text-text-muted">
        <FormattedMessage id="invite.footer" />
      </p>
    </main>
  )
}

function Closed({ title, description }: { title: string; description?: string }) {
  return (
    <Frame>
      <h1 className="font-display text-5xl leading-none uppercase">{title}</h1>
      {description === undefined ? null : <p className="text-lg text-text-muted">{description}</p>}
    </Frame>
  )
}

function InviteScreen() {
  const intl = useIntl()
  const { inviteId } = Route.useParams()
  const [joined, rememberJoined] = useJoined(inviteId)
  const view = useInviteView(inviteId, joined?.playerId)

  /* A closed link answers its state alone, even to whoever joined through it. */
  if (view.state !== 'open') {
    return (
      <Closed
        title={intl.formatMessage({ id: `invite.${view.state}.title` })}
        description={intl.formatMessage({ id: `invite.${view.state}.description` })}
      />
    )
  }
  /* A link to the group leads to its next pelada, and it has none ahead. */
  if (view.session === null) {
    return (
      <Closed
        title={intl.formatMessage({ id: 'invite.noSession.title' })}
        description={intl.formatMessage({ id: 'invite.noSession.description' })}
      />
    )
  }
  return (
    <OpenInvite
      inviteId={inviteId}
      view={view}
      session={view.session}
      joined={joined}
      rememberJoined={rememberJoined}
    />
  )
}

function OpenInvite({
  inviteId,
  view,
  session,
  joined,
  rememberJoined,
}: {
  inviteId: InviteId
  view: OpenView
  session: InviteSession
  /** Kept by this browser: once set, the join form never shows again for this link. */
  joined: Joined | undefined
  rememberJoined: (next: Joined) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const venues = useVenues()

  const [name, setName] = useState('')
  const [lastName, setLastName] = useState('')
  const [goalkeeper, setGoalkeeper] = useState(false)
  const [showError, setShowError] = useState(false)
  /* Phone step, only for invites that ask for it. Any 4 digits pass in the mock. */
  const [phoneStep, setPhoneStep] = useState<'idle' | 'code' | 'verified'>('idle')
  const [code, setCode] = useState('')
  const [phone, setPhone] = useState('')
  /* With its area code, however it is punctuated. */
  const validPhone = phone.replace(/\D/g, '').length >= 10

  /* Read in the browser only: the page is not rendered on the server. */
  const signedIn = useSyncExternalStore(never, hasSession, () => false)
  const venue = venues.find((row) => row.id === session.venueId)
  /* Only the prototype has a phone step; the real API takes a signed-in account instead. */
  const needsAccount = !prototypeEnabled && view.requires !== 'nothing' && !signedIn
  const needsPhone = prototypeEnabled && view.requires !== 'nothing' && phoneStep !== 'verified'
  const validName = name.trim().length >= 1
  const full = session.capacity !== undefined && session.confirmed >= session.capacity
  /*
   * The server's word on their place when it gives one, else what this
   * browser sent, and only for the pelada it was sent for: a link to the
   * group moves on to the next one, which they have not answered.
   */
  const place: RosterPlace =
    session.you ??
    (joined?.sessionId !== session.sessionId
      ? { status: 'unanswered' }
      : joined.answer === 'out'
        ? { status: 'out' }
        : joined.waiting === undefined
          ? { status: 'confirmed' }
          : { status: 'waitlisted', position: joined.waiting })

  function join(answer: 'in' | 'out') {
    if (!validName) {
      setShowError(true)
      return
    }
    const first = name.trim()
    const last = lastName.trim()
    /* Where they stand once in, as far as the counts on screen tell. */
    const waiting = answer === 'in' && full ? session.waitlisted + 1 : undefined
    void joinByInvite({
      inviteId,
      firstName: first,
      ...(last === '' ? {} : { lastName: last }),
      goalkeeper,
      answer,
      sessionId: session.sessionId,
      /* Only the prototype's phone step is a confirmation, and only it trusts this. */
      phoneConfirmed: prototypeEnabled && view.requires !== 'nothing',
    }).then((playerId) => {
      if (playerId === undefined) return
      rememberJoined({
        playerId,
        sessionId: session.sessionId,
        name: displayName({ firstName: first, ...(last === '' ? {} : { lastName: last }) }),
        answer,
        ...(waiting === undefined ? {} : { waiting }),
        guest: view.requires === 'nothing',
      })
    })
  }

  return (
    <Frame>
      <header>
        <p className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="invite.kicker" />
          {dot}
          <FormattedMessage id="invite.from" values={{ group: view.groupName }} />
        </p>
        <h1 className="mt-2 font-display text-6xl leading-none uppercase">
          <FormattedMessage id="invite.title" />
        </h1>
      </header>

      <Card className="flex flex-col gap-3">
        <div>
          <p className="font-display text-5xl leading-none uppercase">
            <FormattedMessage
              id="session.headline"
              values={{
                weekday: format.weekday(session.startsAt),
                time: format.time(session.startsAt),
              }}
            />
          </p>
          <p className="mt-1 text-sm text-text-muted">
            {format.date(session.startsAt)}
            {venue ? (
              <>
                {dot}
                <FormattedMessage
                  id="session.venue"
                  values={{ venue: venue.name, neighborhood: venue.neighborhood }}
                />
              </>
            ) : null}
          </p>
        </div>
        {session.capacity === undefined ? (
          <p className="text-sm font-semibold">
            <FormattedMessage
              id="session.progress.open"
              values={{ confirmed: session.confirmed }}
            />
          </p>
        ) : (
          <Meter
            label={intl.formatMessage({ id: 'session.progress.label' })}
            value={session.confirmed}
            max={session.capacity}
            valueText={intl.formatMessage(
              { id: 'session.progress' },
              { confirmed: session.confirmed, capacity: session.capacity },
            )}
          />
        )}
      </Card>

      {joined ? (
        <section className="flex flex-col gap-3" data-testid="invite-done">
          <h2 className="text-2xl font-semibold">
            {place.status === 'unanswered' ? (
              <FormattedMessage id="invite.done.unanswered" values={{ name: joined.name }} />
            ) : place.status === 'out' ? (
              <FormattedMessage id="invite.done.declined" />
            ) : place.status === 'confirmed' ? (
              <FormattedMessage id="invite.done.confirmed" values={{ name: joined.name }} />
            ) : (
              <FormattedMessage
                id="invite.done.waitlisted"
                values={{ name: joined.name, position: place.position }}
              />
            )}
          </h2>
          <p className="text-text-muted">
            {place.status === 'waitlisted' ? (
              <FormattedMessage id="invite.done.waitlistedHint" />
            ) : (
              <FormattedMessage id="invite.done.hint" />
            )}
          </p>
          <Button
            variant="secondary"
            data-testid="invite-change"
            onClick={() => {
              const answer = place.status === 'out' || place.status === 'unanswered' ? 'in' : 'out'
              /* The link is this guest's only credential: no account, no actor. */
              void answerSession(
                { sessionId: session.sessionId, playerId: joined.playerId, answer },
                { asLinkGuest: true },
              ).then((done) => {
                if (!done) return
                const { playerId, name: joinedName, guest } = joined
                rememberJoined({
                  playerId,
                  sessionId: session.sessionId,
                  name: joinedName,
                  guest,
                  answer,
                  ...(answer === 'in' && full ? { waiting: session.waitlisted + 1 } : {}),
                })
              })
            }}
          >
            {place.status === 'out' || place.status === 'unanswered' ? (
              <FormattedMessage id="session.answer.change.in" />
            ) : (
              <FormattedMessage id="session.answer.change.out" />
            )}
          </Button>
          {/* A link guest's claim: only the prototype has link guests, the real API joins with a session. */}
          {joined.guest && prototypeEnabled ? (
            <Card className="mt-2 flex flex-col gap-2">
              <p className="font-semibold">
                <FormattedMessage id="invite.done.claim" />
              </p>
              <p className="text-sm text-text-muted">
                <FormattedMessage id="invite.done.claimHint" />
              </p>
              <Button
                size="sm"
                data-testid="invite-claim"
                onClick={() => {
                  void claimProfile({ playerId: joined.playerId }, { asLinkGuest: true }).then(
                    (done) => {
                      if (done) rememberJoined({ ...joined, guest: false })
                    },
                  )
                }}
              >
                <FormattedMessage id="invite.phone.send" />
              </Button>
            </Card>
          ) : null}
        </section>
      ) : needsAccount ? (
        <SignInToJoin inviteId={inviteId} />
      ) : needsPhone ? (
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if (phoneStep === 'idle') {
              if (!validPhone) {
                setShowError(true)
                return
              }
              setShowError(false)
              setPhoneStep('code')
            } else if (/^\d{4}$/.test(code)) {
              setShowError(false)
              setPhoneStep('verified')
            } else setShowError(true)
          }}
        >
          <div>
            <h2 className="text-xl font-semibold">
              <FormattedMessage id="invite.phone.title" />
            </h2>
            <p className="text-sm text-text-muted">
              <FormattedMessage id="invite.phone.description" />
            </p>
          </div>
          {phoneStep === 'idle' ? (
            <TextField
              label={intl.formatMessage({ id: 'invite.phone.label' })}
              placeholder={intl.formatMessage({ id: 'invite.phone.placeholder' })}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              value={phone}
              onChange={(event) => {
                setPhone(event.target.value)
              }}
              {...(showError && !validPhone
                ? { error: intl.formatMessage({ id: 'invite.phone.invalid' }) }
                : {})}
            />
          ) : (
            <TextField
              label={intl.formatMessage({ id: 'invite.phone.code' })}
              required
              hint={intl.formatMessage({ id: 'invite.phone.codeHint' })}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={4}
              value={code}
              onChange={(event) => {
                setCode(event.target.value)
              }}
              {...(showError ? { error: intl.formatMessage({ id: 'invite.phone.error' }) } : {})}
            />
          )}
          <Button type="submit" fullWidth>
            {phoneStep === 'idle' ? (
              <FormattedMessage id="invite.phone.send" />
            ) : (
              <FormattedMessage id="invite.phone.verify" />
            )}
          </Button>
        </form>
      ) : (
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            join('in')
          }}
        >
          <TextField
            label={intl.formatMessage({ id: 'invite.name.label' })}
            required
            placeholder={intl.formatMessage({ id: 'invite.name.placeholder' })}
            value={name}
            onChange={(event) => {
              setName(event.target.value)
            }}
            autoComplete="given-name"
            enterKeyHint="done"
            data-testid="invite-name"
            {...(showError && !validName
              ? { error: intl.formatMessage({ id: 'invite.name.error' }) }
              : { hint: intl.formatMessage({ id: 'invite.name.hint' }) })}
          />
          <TextField
            label={intl.formatMessage({ id: 'person.lastName' })}
            value={lastName}
            maxLength={40}
            onChange={(event) => {
              setLastName(event.target.value)
            }}
            autoComplete="family-name"
            enterKeyHint="done"
            data-testid="invite-last-name"
          />
          <Switch
            label={intl.formatMessage({ id: 'invite.goalkeeper' })}
            checked={goalkeeper}
            onCheckedChange={setGoalkeeper}
          />
          <Button type="submit" size="court" fullWidth data-testid="invite-submit">
            {full ? (
              <FormattedMessage id="session.answer.full" />
            ) : (
              <FormattedMessage id="invite.submit" />
            )}
          </Button>
          <Button
            variant="ghost"
            data-testid="invite-decline"
            onClick={() => {
              join('out')
            }}
          >
            <FormattedMessage id="invite.decline" />
          </Button>
        </form>
      )}

      <section>
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="invite.who" />
        </h2>
        <ul className="mt-2 flex flex-wrap gap-2">
          {/* Names only, as the invite answers them: the same name twice is two people. */}
          {session.going.map((person, index) => (
            <li
              key={`${String(index)}-${person}`}
              className="rounded-full border border-border px-3 py-1 text-sm"
            >
              {person}
            </li>
          ))}
        </ul>
      </section>
    </Frame>
  )
}
